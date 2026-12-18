import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSongStore, type Section } from '@/stores/songStore'
import { LAST_VERSION, migratePartiture } from '@/utils/migrateVersions'
import { createPartiture, loadPartiture, updatePartiture } from '@/utils/partiture'

beforeEach(() => {
	setActivePinia(createPinia())
	vi.stubGlobal('useSongStore', useSongStore)
	vi.stubGlobal('migratePartiture', migratePartiture)
})
afterEach(() => vi.unstubAllGlobals())

function section(): Section {
	return {
		id: 'intro', name: 'Intro', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: [{
			id: 'a', type: 1, alias: 'Caixa', lines: 1, vol: .8,
			noteLines: [[[1, [0, 2], 0, 1]]], sticking: { '0:0:1:1': 'iD', '0:0:3:0': 'I' }
		}]
	}
}

describe('Compatibilidad de partituras', () => {
	it.each(['4/4', '6/8'])('migra dos filas de %s desde v1 sin grupos vacíos', beat => {
		const meter = useSongStore().beats.find(b => b.name === beat)!
		const length = meter.numOfGroups * meter.beatsPerBar
		const notes = Array.from({ length: 2 * length }, (_, i) => i % 3)
		const result = migratePartiture({
			version: 1, bpm: 105, beat,
			instruments: [{ type: 1, alias: 'Caixa', lines: 2, vol: 1, notes }]
		})
		const instrument = result.sectionLibrary[0].instruments[0]
		expect(result.version).toBe(LAST_VERSION)
		expect(instrument.noteLines.map(line => line.length)).toEqual([meter.numOfGroups, meter.numOfGroups])
		expect(instrument.noteLines.flat(2)).toEqual(notes)
		expect(instrument).not.toHaveProperty('sticking')
	})

	it('conserva el título y el identificador de una partitura v3', () => {
		const result = migratePartiture({ version: 3, name: 'Entrada', id: 'legacy', song: [], bpm: 80 })
		expect(result).toMatchObject({ name: 'Entrada', id: 'legacy', bpm: 80 })
	})

	it('permite editar las repeticiones de una partitura v4 sin modificar el original', () => {
		const original = section()
		const result = migratePartiture({ version: 4, name: 'Prueba', id: 'v4', bpm: 90, song: [original] })
		expect(result.arrangement).toMatchObject([{ sectionId: 'intro', repeats: 1 }])
		result.song[0].instruments[0].noteLines[0][0][0] = 2
		expect(result.sectionLibrary[0].instruments[0].noteLines[0][0][0]).toBe(1)
	})
})

describe('Guardado y recuperación', () => {
	it('guarda como invitado y vuelve a cargar la composición y las manos desde JSON', async () => {
		const store = useSongStore()
		store.name = 'Ensayo'
		store.bpm = 98
		store.applyComposition([section()], [{ id: 'r', sectionId: 'intro', repeats: 2 }])
		const request = vi.fn().mockResolvedValueOnce({ id: 'abc' })
		vi.stubGlobal('$fetch', request)
		expect(await createPartiture()).toBe('abc')
		const [url, { method, body }] = request.mock.calls[0]
		expect([url, method]).toEqual(['/api/partitures', 'POST'])
		expect(body.song).toHaveLength(2)
		expect(body.song[1].instruments).toEqual(section().instruments)
		request.mockResolvedValueOnce({
			...body, id: 'abc', sectionLibrary: JSON.stringify(body.sectionLibrary),
			arrangement: JSON.stringify(body.arrangement), visibility: 'password'
		})
		store.applyComposition([], [])
		const meta = await loadPartiture('abc', 'prueba')
		expect(request).toHaveBeenLastCalledWith('/api/partitures/abc', { method: 'POST', body: { password: 'prueba' } })
		expect(meta.visibility).toBe('password')
		expect(store.sectionLibrary).toEqual([section()])
		expect(store.sections).toHaveLength(2)
		store.sections[0].instruments[0].sticking!['0:0:1:1'] = 'D'
		expect(store.sections[1].instruments[0].sticking!['0:0:1:1']).toBe('iD')
	})

	it('actualiza sin perder secciones cuando no hay bloques en la composición', async () => {
		const updateItem = vi.fn()
		vi.stubGlobal('useDirectusItems', () => ({ updateItem }))
		useSongStore().applyComposition([section()], [])
		await updatePartiture('abc')
		expect(updateItem).toHaveBeenCalledWith({
			collection: 'partiture', id: 'abc',
			item: expect.objectContaining({ song: [section()], sectionLibrary: [section()], arrangement: [] })
		})
	})

	it('no sustituye la edición actual si el servidor rechaza la lectura', async () => {
		const store = useSongStore()
		store.applyComposition([section()], [])
		vi.stubGlobal('$fetch', vi.fn().mockRejectedValue({ statusCode: 403 }))
		await expect(loadPartiture('privada')).rejects.toMatchObject({ statusCode: 403 })
		expect(store.sectionLibrary).toEqual([section()])
	})
})

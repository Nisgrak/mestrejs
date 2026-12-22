import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Section } from '@/stores/songStore'
import { prepareScore } from '@/utils/compositionAudio'
import { getPlayedDurationMs, getSectionCut } from '@/utils/sectionCut'
import { duplicateRows, expandRepeat, findCompactRepeats, getPlayedRows, getPlayOrder, getRowRepeats, removeRowRepeat, setRowRepeat, unrollSection } from '@/utils/rowRepeats'

vi.mock('@/utils/browserAudio', () => ({
	decodeAudioData: async () => ({ numberOfChannels: 1, getChannelData: () => Float32Array.of(1) }),
	createOfflineAudioContext: () => ({})
}))
afterEach(() => vi.unstubAllGlobals())

// Bar n has its hit on cell n of the first pulse, so every bar can be told apart.
const bar = (n: number) => [[...Array.from({ length: 4 }, (_, i) => i === n % 4 ? 1 : 0)], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
function section(rows: number[][][], rowRepeats?: Section['rowRepeats'], extra: Partial<Section> = {}): Section {
	return {
		id: 's', name: 'Rep', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, rowRepeats, ...extra,
		instruments: [{ id: 'a', type: 0, alias: 'Caixa', lines: 1, vol: 1, noteLines: rows }]
	}
}
const store = { instruments: [{ possibleNotes: [{}, { src: '/sample' }] }] }

describe('Repetición de compases', () => {
	it('suena cada pasada en orden', () => {
		const s = section([bar(0), bar(1), bar(2), bar(3)], [{ from: 1, to: 2, times: 3 }])
		expect(getPlayedRows(s)).toEqual([0, 1, 2, 1, 2, 1, 2, 3])
		expect(getSectionCut(s).total).toBe(32)
		expect(getPlayedDurationMs(s, 120)).toBe(16000)
	})

	it('dice a qué repetición y pasada pertenece cada compás que suena', () => {
		const s = section([bar(0), bar(1), bar(2)], [{ from: 1, to: 1, times: 2 }])
		expect(getPlayOrder(s)).toEqual([{ row: 0 }, { row: 1, repeat: 0, pass: 1 }, { row: 1, repeat: 0, pass: 2 }, { row: 2 }])
	})

	it('ignora rangos fuera de la sección, solapados o de una sola vez', () => {
		const s = section([bar(0), bar(1), bar(2)], [{ from: 1, to: 9, times: 2 }, { from: 2, to: 2, times: 4 }, { from: 0, to: 0, times: 1 }])
		expect(getRowRepeats(s)).toEqual([{ from: 1, to: 2, times: 2 }])
	})

	it('el audio repite los golpes y las manos de cada pasada', async () => {
		vi.stubGlobal('fetch', async () => new Response('sample'))
		const s = section([bar(0), bar(1)], [{ from: 1, to: 1, times: 2 }])
		s.instruments[0].sticking = { '1:0:1:0': 'I' }
		expect(unrollSection(s).instruments[0].sticking).toEqual({ '1:0:1:0': 'I', '2:0:1:0': 'I' })
		const score = await prepareScore([{ id: 'r', sectionId: 's', repeats: 1 }], [s], 120, store)
		expect(score.duration).toBe(6000)
		expect(score.events.map(event => Math.round(event.time - score.pickup))).toEqual([0, 2125, 4125])
	})

	it('el corte cae en el primer y el último compás que suenan', () => {
		const s = section([bar(0), bar(1)], [{ from: 0, to: 1, times: 2 }], { cut: { start: 1, end: 2 } })
		expect(getPlayedDurationMs(s, 60)).toBe((16 - 3) * 1000)
	})

	it('un instrumento con menos compases sigue en su sitio', () => {
		const s = section([bar(0), bar(1), bar(2)], [{ from: 0, to: 1, times: 2 }])
		s.instruments.push({ id: 'b', type: 0, alias: 'Surdo', lines: 1, vol: 1, noteLines: [bar(0)] })
		expect(unrollSection(s).instruments[1].noteLines).toEqual([bar(0), bar(4).map(g => g.map(() => 0)), bar(0)])
	})

	it('compacta compases idénticos seguidos, incluidas sus manos', () => {
		const rows = [bar(0), bar(1), bar(2), bar(1), bar(2), bar(1), bar(2), bar(3), bar(3)]
		const s = section(rows)
		s.instruments[0].sticking = { '1:0:1:0': 'D', '3:0:1:0': 'D', '5:0:1:0': 'D', '7:0:3:0': 'I', '8:0:3:0': 'D' }
		const { section: compact, before, after } = findCompactRepeats(s)
		expect([before, after]).toEqual([9, 5])
		expect(compact.rowRepeats).toEqual([{ from: 1, to: 2, times: 3 }])
		expect(compact.instruments[0].noteLines).toEqual([bar(0), bar(1), bar(2), bar(3), bar(3)])
		expect(compact.instruments[0].sticking).toEqual({ '1:0:1:0': 'D', '3:0:3:0': 'I', '4:0:3:0': 'D' })
		expect(getPlayedRows(compact).length).toBe(9)
	})

	it('desplegar una repetición escribe sus pasadas y mueve las siguientes', () => {
		const s = section([bar(0), bar(1), bar(2), bar(3)], [{ from: 1, to: 1, times: 3 }, { from: 3, to: 3, times: 2 }])
		const open = expandRepeat(s, 0)
		expect(open.instruments[0].noteLines).toEqual([bar(0), bar(1), bar(1), bar(1), bar(2), bar(3)])
		expect(open.rowRepeats).toEqual([{ from: 5, to: 5, times: 2 }])
	})

	it('duplicar, crear, ampliar y quitar repeticiones', () => {
		const s = section([bar(0), bar(1), bar(2)], [{ from: 2, to: 2, times: 2 }])
		const copy = duplicateRows(s, 0, 1)
		expect(copy.instruments[0].noteLines).toEqual([bar(0), bar(1), bar(0), bar(1), bar(2)])
		expect(copy.rowRepeats).toEqual([{ from: 4, to: 4, times: 2 }])
		const wider = setRowRepeat(s, 1, 2, 3)
		expect(wider.rowRepeats).toEqual([{ from: 1, to: 2, times: 3 }])
		expect(removeRowRepeat(wider, 0).rowRepeats).toBeUndefined()
	})
})

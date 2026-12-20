import { describe, expect, it } from 'vitest'
import type { Instrument, Section } from '@/stores/songStore'
import { buildLegacySongFromComposition, normalizeCompositionData } from '@/utils/composition'
import { alternateHands, invertHands, hitKeys, pruneSticking } from '@/utils/sticking'

const legacy: Instrument = {
	id: 'caixa', type: 1, alias: 'Caixa', vol: 1, lines: 1,
	noteLines: [[[1, 0, [2, 0, 1]], [1]]]
}

describe('Digitación', () => {
	it('alterna por golpe, conserva mordentes y permite invertir dos veces', () => {
		const original: Instrument = { ...legacy, sticking: { '0:0:2:0': 'iD' } }
		const result = alternateHands(original)
		expect(Object.values(result.sticking!)).toEqual(['D', 'dI', 'D', 'I'])
		expect(Object.values(alternateHands(original, 'I').sticking!)).toEqual(['I', 'iD', 'I', 'D'])
		expect(Object.values(invertHands(result).sticking!)).toEqual(['I', 'iD', 'I', 'D'])
		expect(invertHands(invertHands(result))).toEqual(result)
		expect(invertHands(original).sticking).toEqual({ '0:0:2:0': 'dI' })
		expect(original.sticking).toEqual({ '0:0:2:0': 'iD' })
	})
	it('respeta el formato anterior y salta silencios', () => {
		expect(pruneSticking(legacy)).toBe(legacy)
		expect(hitKeys(legacy)).toEqual(['0:0:0:0', '0:0:2:0', '0:0:2:2', '0:1:0:0'])
	})
	it('elimina marcas huérfanas sin mover las de otros grupos', () => {
		const instrument: Instrument = { ...legacy, sticking: { '0:0:2:2': 'iD', '0:1:0:0': 'I' } }
		expect(pruneSticking({ ...instrument, noteLines: [[[1], [1]]] }).sticking).toEqual({ '0:1:0:0': 'I' })
		expect(pruneSticking({ ...instrument, noteLines: [] })).not.toHaveProperty('sticking')
	})
	it.each([legacy, { ...legacy, sticking: { '0:0:2:2': 'dI' } } as Instrument])('conserva notas y marcas al serializar y repetir $id', instrument => {
		const section: Section = { id: 'a', name: 'A', instruments: [instrument], beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 } }
		const data = normalizeCompositionData(JSON.stringify([section]), [{ id: 'r', sectionId: 'a', repeats: 2 }])!
		const song = buildLegacySongFromComposition(data.sectionLibrary, data.arrangement)
		expect(song.map(s => s.instruments[0])).toEqual([instrument, instrument])
		expect(song[0].instruments[0].noteLines).toEqual(legacy.noteLines)
	})
})

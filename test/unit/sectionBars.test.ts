import { describe, expect, it } from 'vitest'
import type { Instrument, Section } from '@/stores/songStore'
import { linkRows, syncLinks } from '@/utils/linkedBars'
import { addBars, deleteRows, repeatVoice } from '@/utils/rowRepeats'

const bar = (n: number, pulses = 4) => Array.from({ length: pulses }, (_, g) => [g ? 0 : n, 0, 0, 0])
const voice = (id: string, ...rows: number[]): Instrument => ({ id, type: 0, alias: id, lines: 1, vol: 1, noteLines: rows.map(n => bar(n)) })
const section = (instruments: Instrument[], extra: Partial<Section> = {}): Section =>
	({ id: 's', name: 'S', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, instruments, ...extra })
const first = (instrument: Instrument) => instrument.noteLines.map(line => line[0][0])

describe('Compases de todo el corte', () => {
	it('añade el compás en todas las voces y la que repite sigue con su patrón', () => {
		const caixa = linkRows(voice('caixa', 1, 2), 0, 1, 3, () => bar(0))
		const next = addBars(section([voice('timba', 5, 6, 7, 8), caixa, voice('corta', 3)]))
		expect(next.instruments.map(first)).toEqual([[5, 6, 7, 8, 0], [1, 2, 1, 2, 1], [3, 0, 0, 0, 0]])
	})

	it('borra compases en todas las voces y encoge las repeticiones', () => {
		const next = deleteRows(section([voice('a', 1, 2, 3, 4)], { rowRepeats: [{ from: 1, to: 2, times: 3 }], cut: { start: 1, end: 1 } }), 0, 1)
		expect(first(next.instruments[0])).toEqual([3, 4])
		expect(next.rowRepeats).toEqual([{ from: 0, to: 0, times: 3 }])
		expect(next.cut).toEqual({ start: 0, end: 1 })
	})

	it('al borrar el original, la primera copia ocupa su lugar y las demás la siguen', () => {
		const next = deleteRows(section([linkRows(voice('a', 1), 0, 0, 3, () => bar(0))]), 0, 0)
		expect(first(next.instruments[0])).toEqual([1, 1, 1])
		expect(next.instruments[0].links).toEqual({ 1: 0, 2: 0 })
	})

	it('no borra el único compás', () => {
		const only = section([voice('a', 1)])
		expect(deleteRows(only, 0, 0)).toBe(only)
	})

	it('al repetir una voz más allá del final alarga también las demás', () => {
		const next = repeatVoice(section([voice('timba', 5), voice('caixa', 1)]), 'caixa', 0, 0, 2)
		expect(next.instruments.map(first)).toEqual([[5, 0, 0], [1, 1, 1]])
	})

	it('una copia conserva los pulsos de su compás', () => {
		const next = syncLinks({ ...voice('a'), noteLines: [bar(1, 2), bar(0, 4)], links: { 1: 0 } })
		expect(next.noteLines[1]).toEqual(bar(1, 4))
	})
})

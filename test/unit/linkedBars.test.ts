import { describe, expect, it } from 'vitest'
import type { Instrument, Section } from '@/stores/songStore'
import { barRanges, foldCopies, getHiddenCopies, getLinks, linkRows, nextLinkedSource, syncLinks, unlinkRows } from '@/utils/linkedBars'
import { duplicateRows, findCompactRepeats } from '@/utils/rowRepeats'

const bar = (n: number) => [[n, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
const silent = () => bar(0)
function caixa(rows: number[][][], extra: Partial<Instrument> = {}): Instrument {
	return { id: 'c', type: 0, alias: 'Caixa', lines: 1, vol: 1, noteLines: rows, ...extra }
}

describe('Compases enlazados de un instrumento', () => {
	it('solo deja sin escribir una copia si otra voz sigue escrita en ese compás', () => {
		const fixed = caixa([bar(1), bar(1), bar(1)], { links: { 1: 0, 2: 0 } })
		const other = caixa([bar(1), bar(2), bar(1)], { links: { 2: 0 } })
		expect(getHiddenCopies([fixed, other]).map(rows => [...rows])).toEqual([[1], []])
		// A solas se ve entera, y una voz más corta no cuenta en los compases que no tiene.
		expect(getHiddenCopies([fixed, other], [fixed]).map(rows => [...rows])).toEqual([[], []])
		expect(getHiddenCopies([fixed, caixa([bar(1), bar(2)])]).map(rows => [...rows])).toEqual([[1], []])
	})

	it('junta las copias seguidas en una repetición', () => {
		const same = () => '4/4'
		const four = [bar(1), bar(1), bar(1), bar(1)]
		expect(foldCopies(caixa(four, { links: { 1: 0, 2: 0, 3: 0 } }), same)).toEqual([{ from: 0, to: 0, times: 4 }])
		expect(foldCopies(caixa([bar(1), bar(2), bar(1), bar(2)], { links: { 2: 0, 3: 1 } }), same)).toEqual([{ from: 0, to: 1, times: 2 }])
		// Una copia suelta se escribe, y los compases iguales sin enlazar también.
		expect(foldCopies(caixa([bar(1), bar(2), bar(1)], { links: { 2: 0 } }), same)).toEqual([])
		expect(foldCopies(caixa(four), same)).toEqual([])
		// Un compás apartado (recortado o dentro de otra repetición) corta la serie.
		expect(foldCopies(caixa(four, { links: { 1: 0, 2: 0, 3: 0 } }), row => row === 3 ? undefined : '4/4')).toEqual([{ from: 0, to: 0, times: 3 }])
	})

	it('nombra los compases por tramos', () => {
		expect(barRanges([1, 2, 3, 5])).toBe('2–4, 6')
	})

	it('repite un compás hasta el final y crea los que faltan', () => {
		const linked = linkRows(caixa([bar(1)], { sticking: { '0:0:0:0': 'D' } }), 0, 0, 3, silent)
		expect(linked.noteLines).toEqual([bar(1), bar(1), bar(1), bar(1)])
		expect(linked.links).toEqual({ 1: 0, 2: 0, 3: 0 })
		expect(linked.sticking).toEqual({ '0:0:0:0': 'D', '1:0:0:0': 'D', '2:0:0:0': 'D', '3:0:0:0': 'D' })
	})

	it('alterna un patrón de dos compases y sustituye lo que había', () => {
		const linked = linkRows(caixa([bar(1), bar(2), bar(3), bar(3), bar(3)]), 0, 1, 4, silent)
		expect(linked.noteLines).toEqual([bar(1), bar(2), bar(1), bar(2), bar(1)])
		expect(nextLinkedSource(linked)).toBe(1)
	})

	it('al cambiar el original cambian las copias; desenlazar deja la copia como estaba', () => {
		const linked = linkRows(caixa([bar(1), bar(0), bar(0)]), 0, 0, 2, silent)
		const edited = syncLinks({ ...linked, noteLines: [bar(2), ...linked.noteLines.slice(1)] })
		expect(edited.noteLines).toEqual([bar(2), bar(2), bar(2)])
		const loose = unlinkRows(edited, [2])
		expect(getLinks(loose)).toEqual(new Map([[1, 0]]))
		expect(loose.noteLines[2]).toEqual(bar(2))
	})

	it('ignora enlaces rotos y nunca encadena copias', () => {
		expect(getLinks(caixa([bar(1), bar(1)], { links: { 1: 0, 5: 0, 0: 1 } }))).toEqual(new Map([[1, 0]]))
	})

	it('duplicar o compactar compases mantiene los enlaces en su sitio', () => {
		const section: Section = {
			id: 's', name: 'S', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 },
			instruments: [
				{ ...linkRows(caixa([bar(1)]), 0, 0, 3, silent), id: 'c' },
				caixa([bar(5), bar(6), bar(5), bar(6)], { id: 't', alias: 'Timba' })
			]
		}
		expect(duplicateRows(section, 1, 1).instruments[0].links).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0 })
		const compact = findCompactRepeats(section).section
		expect(compact.rowRepeats).toEqual([{ from: 0, to: 1, times: 2 }])
		expect(compact.instruments[0].links).toEqual({ 1: 0 })
	})
})

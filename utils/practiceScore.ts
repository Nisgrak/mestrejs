import type { ArrangementItem, Section } from '../stores/songStore'
import type { Sticking } from './sticking'

const beat = { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }
const CAIXA = 1
const SURDO = 4

// "x-.. " style patterns read like the score: one character per cell, one group per pulse.
const marks: Record<string, number> = { '.': 0, x: 1, '-': 2 }
function bar(pattern: string) {
	return pattern.split(' ').map(group => [...group].map(mark => marks[mark]))
}

function voice(id: string, type: number, alias: string, bars: string[], sticking?: Record<string, Sticking>) {
	return { id, type, alias, lines: bars.length, vol: 1, noteLines: bars.map(bar), ...(sticking && { sticking }) }
}

// Hands for the first hits of a pattern, alternating, so the last ones are left to write.
function hands(pattern: string, pending: number): Record<string, Sticking> {
	const keys = bar(pattern).flatMap((group, g) => group.flatMap((hit, i) => hit ? [`0:${g}:${i}:0`] : []))
	return Object.fromEntries(keys.slice(0, keys.length - pending).map((key, i) => [key, i % 2 ? 'I' : 'D']))
}

const CAIXA_BAR = 'x--x --x- x--x ....'

/** The score used by the guided tour. It is never saved nor kept as a draft. */
export function createPracticeScore(): { name: string, bpm: number, sectionLibrary: Section[], arrangement: ArrangementItem[] } {
	return {
		name: 'Partitura de práctica',
		bpm: 90,
		sectionLibrary: [
			{ id: 'practica-ritmo', name: 'Ritmo', beat, instruments: [
				voice('practica-caixa', CAIXA, 'Caixa', [CAIXA_BAR], hands(CAIXA_BAR, 3)),
				voice('practica-surdo', SURDO, 'Surdo', ['x... .... -... ....'])
			] },
			{ id: 'practica-final', name: 'Final', beat, instruments: [
				voice('practica-caixa-final', CAIXA, 'Caixa', ['x.x. x.x. x... ....']),
				voice('practica-surdo-final', SURDO, 'Surdo', ['x... x... x... ....'])
			] }
		],
		arrangement: [
			{ id: 'practica-bloque-1', sectionId: 'practica-ritmo', repeats: 4 },
			{ id: 'practica-bloque-2', sectionId: 'practica-final', repeats: 1 }
		]
	}
}

/** Small cuts for the live examples of the guide page. */
export function createDemoSection(kind: 'golpes' | 'digitacion' | 'compases'): Section {
	const id = `guia-${kind}`
	if (kind === 'golpes') return { id, name: 'Mi primer corte', beat, instruments: [voice(id + '-1', CAIXA, 'Caixa', ['x--x ..x. .... ....'])] }
	if (kind === 'digitacion') return { id, name: 'Digitación', beat, instruments: [voice(id + '-1', CAIXA, 'Caixa', [CAIXA_BAR], hands(CAIXA_BAR, 5))] }
	return { id, name: 'Repeticiones', beat, instruments: [
		voice(id + '-1', CAIXA, 'Caixa', ['x--x --x- x--x --x-', 'x.x. x.x. x... ....']),
		voice(id + '-2', SURDO, 'Surdo', ['x... .... -... ....', 'x... x... x... ....'])
	] }
}

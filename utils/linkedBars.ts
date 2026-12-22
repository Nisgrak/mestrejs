import type { Instrument, Note } from '@/stores/songStore'
import { generateNewLine } from './lines'

// Bars of one instrument that copy another of its bars: { copy row: original row }.
// Copies stay written out in noteLines, so audio, printing and cuts read them as plain bars;
// the link only keeps them in step with their original while editing.
export function getLinks(instrument: Pick<Instrument, 'links' | 'noteLines'>): Map<number, number> {
	const rows = instrument.noteLines.length
	const links = new Map<number, number>()
	for (const [key, value] of Object.entries(instrument.links ?? {})) {
		const copy = Number(key)
		const source = Math.floor(Number(value))
		if (Number.isInteger(copy) && copy < rows && source >= 0 && source < copy) links.set(copy, source)
	}
	// An original is never a copy itself.
	for (const [copy, source] of links) if (links.has(source)) links.delete(copy)
	return links
}

function toRecord(links: Map<number, number>) {
	return links.size ? Object.fromEntries([...links].sort((a, b) => a[0] - b[0]).map(([copy, source]) => [String(copy), source])) : undefined
}

function withLinks(instrument: Instrument, links: Map<number, number>): Instrument {
	const { links: _, ...rest } = instrument
	const record = toRecord(links)
	return record ? { ...rest, links: record } : rest
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

// Rewrites every copy from its original, notes and hands.
export function syncLinks(instrument: Instrument): Instrument {
	const links = getLinks(instrument)
	if (!links.size) return instrument.links ? withLinks(instrument, links) : instrument
	const noteLines = instrument.noteLines.slice()
	const sticking = { ...instrument.sticking }
	for (const key of Object.keys(sticking)) if (links.has(Number(key.split(':')[0]))) delete sticking[key]
	for (const [copy, source] of links) {
		// The copy keeps its own pulses, or a 2/4 original would knock a 4/4 bar out of line.
		const width = noteLines[copy].length
		noteLines[copy] = noteLines[copy].map((group, g) => noteLines[source][g] ? clone(noteLines[source][g]) : group.map(() => 0))
		for (const [key, hand] of Object.entries(instrument.sticking ?? {})) {
			const [row, ...rest] = key.split(':')
			if (Number(row) === source && Number(rest[0]) < width) sticking[[copy, ...rest].join(':')] = hand
		}
	}
	const result = withLinks({ ...instrument, noteLines }, links)
	if (Object.keys(sticking).length) result.sticking = sticking
	else delete result.sticking
	return result
}

// Copies bars from–to of this instrument over the next bars, `times` in total or up to `end`.
// Bars it lacks are added; bars that were copies of something else take the new original.
export function linkRows(instrument: Instrument, from: number, to: number, end: number, emptyBar: (row: number) => Note[][]): Instrument {
	const links = getLinks(instrument)
	const noteLines = instrument.noteLines.slice()
	while (noteLines.length <= end) noteLines.push(emptyBar(noteLines.length))
	const size = to - from + 1
	for (let row = to + 1; row <= end; row++) {
		const source = from + (row - to - 1) % size
		links.set(row, links.get(source) ?? source)
	}
	return syncLinks(withLinks({ ...instrument, noteLines }, links))
}

export function unlinkRows(instrument: Instrument, rows?: number[]): Instrument {
	const links = getLinks(instrument)
	for (const row of rows ?? [...links.keys()]) links.delete(row)
	return withLinks(instrument, links)
}

// A bar added after a copy keeps the pattern going: after copies of 1 comes another copy of 1,
// after copies of 1–2 ending on 2 comes 1.
export function nextLinkedSource(instrument: Instrument): number | undefined {
	const links = getLinks(instrument)
	const last = instrument.noteLines.length - 1
	const source = links.get(last)
	if (source === undefined) return undefined
	return links.get(source + 1) ?? (source + 1 < last ? source + 1 : source)
}

// Keeps links on the same bars when rows are repeated, reordered or dropped ({ new index: old row }).
export function moveLinks(instrument: Instrument, order: number[]): Record<string, number> | undefined {
	const links = getLinks(instrument)
	if (!links.size) return undefined
	const moved = new Map<number, number>()
	// When an original is deleted, its first copy takes over and the others follow it.
	const heirs = new Map<number, number>()
	order.forEach((row, index) => {
		const source = links.get(row)
		if (source === undefined) return
		const target = index ? order.lastIndexOf(source, index - 1) : -1
		if (target >= 0) moved.set(index, target)
		else if (heirs.has(source)) moved.set(index, heirs.get(source)!)
		else heirs.set(source, index)
	})
	return toRecord(moved)
}

export function emptyBar(pulses: number, beatsPerBar: number) {
	return generateNewLine(pulses, beatsPerBar)
}

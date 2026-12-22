import type { Instrument, Note } from '@/stores/songStore'
import { generateNewLine } from './lines'
import type { RowRepeat } from '@/stores/songStore'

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

// Copies that can go unwritten, per voice: a bar keeps at least one voice, so when every voice
// copies there, all of them stay. `shown` are the voices on screen.
export function getHiddenCopies(instruments: Pick<Instrument, 'links' | 'noteLines'>[], shown = instruments): Set<number>[] {
	const written = shown.map(instrument => ({ rows: instrument.noteLines.length, links: getLinks(instrument) }))
	return instruments.map(instrument => shown.includes(instrument)
		? new Set([...getLinks(instrument).keys()].filter(row => written.some(voice => row < voice.rows && !voice.links.has(row))))
		: new Set())
}

// Copies in a row written as a repeat of their original, for one voice on its own: A A A → A ×3,
// A B A B → A B ×2. `kind` names what a bar must share to be folded; undefined keeps it apart.
export function foldCopies(instrument: Pick<Instrument, 'links' | 'noteLines'>, kind: (row: number) => string | undefined): RowRepeat[] {
	const links = getLinks(instrument)
	const rows = instrument.noteLines.length
	const original = (row: number) => links.get(row) ?? row
	const folds: RowRepeat[] = []
	for (let from = 0; from < rows; from++) {
		let best: RowRepeat | undefined
		for (let size = 1; from + size * 2 <= rows; size++) {
			let end = from
			while (end < rows && kind(end) !== undefined && kind(end) === kind(from) && (end < from + size || original(end) === original(end - size))) end++
			const times = Math.floor((end - from) / size)
			if (times > 1 && (times - 1) * size > (best ? (best.times - 1) * (best.to - best.from + 1) : 0)) best = { from, to: from + size - 1, times }
		}
		if (!best) continue
		folds.push(best)
		from += (best.to - best.from + 1) * best.times - 1
	}
	return folds
}

// [1, 2, 3, 5] → "2–4, 6", as bar numbers.
export function barRanges(rows: number[]): string {
	const ranges: [number, number][] = []
	for (const row of [...rows].sort((a, b) => a - b)) {
		const last = ranges.at(-1)
		if (last && row === last[1] + 1) last[1] = row
		else ranges.push([row, row])
	}
	return ranges.map(([from, to]) => from === to ? from + 1 : `${from + 1}–${to + 1}`).join(', ')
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

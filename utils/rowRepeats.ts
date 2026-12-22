import type { Instrument, RowRepeat, Section } from '@/stores/songStore'
import { generateNewLine } from './lines'
import { emptyBar, linkRows, moveLinks, nextLinkedSource, syncLinks } from './linkedBars'

type RepeatSection = Pick<Section, 'instruments' | 'rowRepeats'>

export const MAX_ROW_REPEATS = 16

function rowWidth(section: Section, row: number) {
	return Math.max(0, ...section.instruments.map(instrument => instrument.noteLines[row]?.length ?? 0)) || section.beat.numOfGroups
}

function rowCount(section: Pick<Section, 'instruments'>) {
	return Math.max(0, ...section.instruments.map(instrument => instrument.noteLines.length))
}

// Ranges written by hand or by an importer may be out of order, overlap or point past the last row:
// keep the valid ones so playback, layout and printing always agree.
export function getRowRepeats(section: RepeatSection): RowRepeat[] {
	const rows = rowCount(section)
	const ranges = (section.rowRepeats ?? [])
		.map(({ from, to, times }) => ({ from: Math.floor(from), to: Math.min(rows - 1, Math.floor(to)), times: Math.min(MAX_ROW_REPEATS, Math.floor(times)) }))
		.filter(({ from, to, times }) => from >= 0 && to >= from && times >= 2)
		.sort((a, b) => a.from - b.from)
	return ranges.filter((range, index) => !index || range.from > ranges[index - 1].to)
}

// Bars in the order they sound (0, 1, 2, 1, 2, 3… for rows 1–2 ×2), with the repeat (its index in getRowRepeats) and pass each one belongs to.
// Audio, highlighting and the pass counter all read this order, so they can never disagree.
export function getPlayOrder(section: RepeatSection) {
	const rows = rowCount(section)
	const order: { row: number, repeat?: number, pass?: number }[] = []
	const repeats = getRowRepeats(section)
	for (let row = 0; row < rows; row++) {
		const index = repeats.findIndex(({ from }) => from === row)
		if (index < 0) {
			order.push({ row })
			continue
		}
		const range = repeats[index]
		for (let pass = 1; pass <= range.times; pass++) {
			for (let r = range.from; r <= range.to; r++) order.push({ row: r, repeat: index, pass })
		}
		row = range.to
	}
	return order
}

export function getPlayedRows(section: RepeatSection) {
	return getPlayOrder(section).map(({ row }) => row)
}

function moveSticking(instrument: Instrument, rows: number[]) {
	if (!instrument.sticking) return undefined
	const sticking: Instrument['sticking'] = {}
	rows.forEach((source, target) => {
		for (const [key, hand] of Object.entries(instrument.sticking!)) {
			const [row, ...rest] = key.split(':')
			if (Number(row) === source) sticking[[target, ...rest].join(':')] = hand
		}
	})
	return Object.keys(sticking).length ? sticking : undefined
}

// Rebuild a section from a list of its written rows (repeated, reordered or dropped).
// An instrument with fewer bars gets silent bars where it has none, so every voice stays on the
// same bars; silent bars left over at its end are dropped again.
function pickRows<T extends Section>(section: T, rows: number[]): T {
	const instruments = section.instruments.map(instrument => {
		let length = rows.length
		while (length && !instrument.noteLines[rows[length - 1]]) length--
		const kept = rows.slice(0, length)
		const noteLines = kept.map(row => instrument.noteLines[row] ?? generateNewLine(rowWidth(section, row), section.beat.beatsPerBar))
		const result: Instrument = { ...instrument, noteLines }
		const sticking = moveSticking(instrument, kept)
		if (sticking) result.sticking = sticking
		else delete result.sticking
		const links = moveLinks(instrument, kept)
		if (links) result.links = links
		else delete result.links
		return result
	})
	const { rowRepeats: _, rowBeatNames, ...rest } = section
	const names = rowBeatNames && rows.map(row => rowBeatNames[row] ?? null)
	return { ...rest, instruments, ...(names?.some(Boolean) ? { rowBeatNames: names } : {}) } as T
}

// What the audio compiler gets: every pass written out, with no repeats left.
export function unrollSection<T extends Section>(section: T): T {
	if (!getRowRepeats(section).length) return section
	return pickRows(section, getPlayedRows(section))
}

function rowKey(section: Section, row: number) {
	return JSON.stringify([section.rowBeatNames?.[row] ?? null, ...section.instruments.map(instrument => [
		instrument.noteLines[row] ?? null,
		Object.entries(instrument.sticking ?? {}).filter(([key]) => key.split(':')[0] === String(row)).map(([key, hand]) => [key.slice(key.indexOf(':')), hand]).sort()
	])])
}

// Finds runs of identical bars (hits and hands in every instrument) and writes each run once.
// Blocks of up to four bars are tried; the one that saves the most rows wins.
export function findCompactRepeats(section: Section) {
	const flat = unrollSection(section)
	const rows = rowCount(flat)
	const keys = Array.from({ length: rows }, (_, row) => rowKey(flat, row))
	const kept: number[] = []
	const repeats: RowRepeat[] = []
	for (let row = 0; row < rows;) {
		let best = { size: 1, times: 1 }
		for (let size = 1; size <= 4; size++) {
			let times = 1
			while (row + (times + 1) * size <= rows && keys.slice(row, row + size).every((key, i) => key === keys[row + times * size + i])) times++
			if (times > 1 && times <= MAX_ROW_REPEATS && (times - 1) * size > (best.times - 1) * best.size) best = { size, times }
		}
		const from = kept.length
		for (let i = 0; i < best.size; i++) kept.push(row + i)
		if (best.times > 1) repeats.push({ from, to: from + best.size - 1, times: best.times })
		row += best.size * best.times
	}
	const compact = pickRows(flat, kept)
	if (repeats.length) compact.rowRepeats = repeats
	return { section: compact, repeats, before: rows, after: kept.length }
}

// Writes one repeat out as real rows, so a pass (usually the last) can be changed on its own.
export function expandRepeat(section: Section, index: number): Section {
	const repeats = getRowRepeats(section)
	const range = repeats[index]
	if (!range) return section
	const rows = rowCount(section)
	const order: number[] = []
	for (let row = 0; row < rows; row++) {
		if (row !== range.from) {
			order.push(row)
			continue
		}
		for (let pass = 0; pass < range.times; pass++) for (let r = range.from; r <= range.to; r++) order.push(r)
		row = range.to
	}
	const added = (range.times - 1) * (range.to - range.from + 1)
	const others = repeats.filter((_, i) => i !== index).map(r => r.from > range.to ? { ...r, from: r.from + added, to: r.to + added } : r)
	const result = pickRows(section, order)
	if (others.length) result.rowRepeats = others
	return result
}

// Inserts copies of rows from–to right after them, keeping later repeats on the same bars.
export function duplicateRows(section: Section, from: number, to: number): Section {
	const rows = rowCount(section)
	const order = Array.from({ length: rows }, (_, row) => row)
	const copies = order.slice(from, to + 1)
	order.splice(to + 1, 0, ...copies)
	const count = copies.length
	const repeats = getRowRepeats(section).map(r =>
		r.from > to ? { ...r, from: r.from + count, to: r.to + count } : r.to > to ? { ...r, to: r.to + count } : r)
	const result = pickRows(section, order)
	if (repeats.length) result.rowRepeats = repeats
	return result
}

// Adds or widens a repeat over rows from–to; repeats it touches are merged into it.
export function setRowRepeat(section: Section, from: number, to: number, times: number): Section {
	const repeats = getRowRepeats(section)
	const touching = repeats.filter(r => r.to >= from && r.from <= to)
	const range = {
		from: Math.min(from, ...touching.map(r => r.from)),
		to: Math.max(to, ...touching.map(r => r.to)),
		times: Math.min(MAX_ROW_REPEATS, Math.max(2, times))
	}
	const next = [...repeats.filter(r => !touching.includes(r)), range].sort((a, b) => a.from - b.from)
	return { ...section, rowRepeats: next }
}

export function removeRowRepeat(section: Section, index: number): Section {
	const next = getRowRepeats(section).filter((_, i) => i !== index)
	const { rowRepeats: _, ...rest } = section
	return next.length ? { ...rest, rowRepeats: next } : rest
}

// Adds bars at the end of every voice. A voice that ends in copies goes on with its pattern;
// one that was shorter gets silent bars first, so all of them end together.
export function addBars(section: Section, count = 1): Section {
	const rows = rowCount(section)
	const { beatsPerBar, numOfGroups } = section.beat
	const instruments = section.instruments.map(instrument => {
		const noteLines = instrument.noteLines.slice()
		while (noteLines.length < rows) noteLines.push(emptyBar(rowWidth(section, noteLines.length), beatsPerBar))
		let next: Instrument = { ...instrument, noteLines }
		for (let i = 0; i < count; i++) {
			const source = nextLinkedSource(next)
			const row = next.noteLines.length
			next = { ...next, noteLines: [...next.noteLines, emptyBar(numOfGroups, beatsPerBar)] }
			if (source !== undefined) next.links = { ...next.links, [row]: source }
		}
		return syncLinks(next)
	})
	return { ...section, instruments }
}

// Deletes bars from–to in every voice; repeats shrink with them and a cut on a deleted end goes too.
export function deleteRows(section: Section, from: number, to: number): Section {
	const rows = rowCount(section)
	const order = Array.from({ length: rows }, (_, row) => row).filter(row => row < from || row > to)
	if (!order.length) return section
	const repeats = getRowRepeats(section).flatMap(r => {
		const kept = order.flatMap((row, index) => row >= r.from && row <= r.to ? [index] : [])
		return kept.length ? [{ from: kept[0], to: kept.at(-1)!, times: r.times }] : []
	})
	const result = pickRows(section, order)
	// A voice that only had the deleted bars still needs one to write on.
	result.instruments = result.instruments.map(instrument => instrument.noteLines.length ? instrument
		: { ...instrument, noteLines: [emptyBar(rowWidth(section, order[0]), section.beat.beatsPerBar)] })
	if (repeats.length) result.rowRepeats = repeats
	if (result.cut) {
		const start = from === 0 ? 0 : result.cut.start
		const end = to >= rows - 1 ? 0 : result.cut.end
		if (start || end) result.cut = { start, end }
		else delete result.cut
	}
	return result
}

// One voice plays bars from–to again up to `end`, while the others keep their own bars.
export function repeatVoice(section: Section, id: string, from: number, to: number, end: number): Section {
	const missing = end + 1 - rowCount(section)
	const next = missing > 0 ? addBars(section, missing) : section
	return { ...next, instruments: next.instruments.map(instrument => instrument.id !== id ? instrument
		: linkRows(instrument, from, to, end, row => emptyBar(rowWidth(next, row), next.beat.beatsPerBar))) }
}

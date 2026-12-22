import type { Section } from '@/stores/songStore'
import { getPlayedRows } from './rowRepeats'

type CutSection = Pick<Section, 'beat' | 'instruments' | 'cut' | 'rowRepeats'>

function count(value: unknown, max: number) {
	const number = Math.floor(Number(value))
	return Number.isFinite(number) ? Math.min(max, Math.max(0, number)) : 0
}

// Each group lasts one pulse, so a row's pulses are its groups. Rows may differ
// (a 2/4 or 5/4 bar inside a 4/4 section); the widest instrument sets the row.
export function getRowPulses(section: CutSection) {
	const rows = Math.max(0, ...section.instruments.map(instrument => instrument.noteLines.length))
	return Array.from({ length: rows }, (_, row) =>
		Math.max(0, ...section.instruments.map(instrument => instrument.noteLines[row]?.length ?? 0)) || section.beat.numOfGroups)
}

// Time signature shown for a row: the section's own when it has its usual pulses,
// otherwise the same unit with as many pulses as the row has (5 pulses of 4/4 → 5/4).
export function getRowMeter(section: Pick<Section, 'beat' | 'rowBeatNames'>, pulses: number, row: number) {
	const named = section.rowBeatNames?.[row]
	if (named) return named
	const { name, numOfGroups } = section.beat
	if (pulses === numOfGroups) return name
	const [top, unit] = name.split('/').map(Number)
	return top && unit && top % numOfGroups === 0 ? `${pulses * top / numOfGroups}/${unit}` : `${pulses} pulsos`
}

// Pulses left out at the start of the first bar and at the end of the last one.
// A cut that would leave nothing is ignored, so old or broken data always plays.
export function getSectionCut(section: CutSection) {
	const rowPulses = getRowPulses(section)
	const rows = rowPulses.length
	// Repeated bars count once per pass. The cut still falls on the first and last written bar,
	// which are also the first and last to sound.
	const total = getPlayedRows(section).reduce((sum, row) => sum + rowPulses[row], 0)
	const first = rowPulses[0] ?? section.beat.numOfGroups
	const last = rowPulses.at(-1) ?? section.beat.numOfGroups
	const start = count(section.cut?.start, first - 1)
	const end = count(section.cut?.end, last - 1)
	if (start + end >= total) return { start: 0, end: 0, rows, rowPulses, total }
	return { start, end, rows, rowPulses, total }
}

export function isCutPulse(cut: ReturnType<typeof getSectionCut>, row: number, pulse: number) {
	return (row === 0 && pulse < cut.start) || (row === cut.rows - 1 && pulse >= cut.rowPulses[row] - cut.end)
}

export function getPulseMs(bpm: number) {
	return 60000 / bpm
}

// The start cut only applies to the first repeat and the end cut to the last, like a pickup bar.
export function getSectionWindow(section: CutSection, bpm: number, repeat = 0, repeats = 1) {
	const { start, end, total } = getSectionCut(section)
	const pulseMs = getPulseMs(bpm)
	return {
		fromMs: repeat === 0 ? start * pulseMs : 0,
		toMs: (total - (repeat === repeats - 1 ? end : 0)) * pulseMs
	}
}

export function getPlayedDurationMs(section: CutSection, bpm: number, repeats = 1) {
	const { start, end, total } = getSectionCut(section)
	return (total * repeats - start - end) * getPulseMs(bpm)
}

import type { Section } from '@/stores/songStore'

type CutSection = Pick<Section, 'beat' | 'instruments' | 'cut'>

function count(value: unknown, max: number) {
	const number = Math.floor(Number(value))
	return Number.isFinite(number) ? Math.min(max, Math.max(0, number)) : 0
}

// Pulses left out at the start of the first bar and at the end of the last one.
// A cut that would leave nothing is ignored, so old or broken data always plays.
export function getSectionCut(section: CutSection) {
	const pulses = section.beat.numOfGroups
	const rows = Math.max(0, ...section.instruments.map(instrument => instrument.noteLines.length))
	const start = count(section.cut?.start, pulses - 1)
	const end = count(section.cut?.end, pulses - 1)
	if (start + end >= rows * pulses) return { start: 0, end: 0, rows, pulses }
	return { start, end, rows, pulses }
}

export function isCutPulse(cut: ReturnType<typeof getSectionCut>, row: number, pulse: number) {
	return (row === 0 && pulse < cut.start) || (row === cut.rows - 1 && pulse >= cut.pulses - cut.end)
}

export function getPulseMs(bpm: number) {
	return 60000 / bpm
}

// The start cut only applies to the first repeat and the end cut to the last, like a pickup bar.
export function getSectionWindow(section: CutSection, bpm: number, repeat = 0, repeats = 1) {
	const { start, end, rows, pulses } = getSectionCut(section)
	const pulseMs = getPulseMs(bpm)
	return {
		fromMs: repeat === 0 ? start * pulseMs : 0,
		toMs: (rows * pulses - (repeat === repeats - 1 ? end : 0)) * pulseMs
	}
}

export function getPlayedDurationMs(section: CutSection, bpm: number, repeats = 1) {
	const { start, end, rows, pulses } = getSectionCut(section)
	return (rows * pulses * repeats - start - end) * getPulseMs(bpm)
}

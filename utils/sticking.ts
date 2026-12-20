import type { Instrument } from '@/stores/songStore'

export type Sticking = 'D' | 'I' | 'iD' | 'dI'

export type StickingBrush = Sticking | 'erase'

export function withMordente(hand: Sticking, enabled: boolean): Sticking {
	return hand.endsWith('D') ? (enabled ? 'iD' : 'D') : (enabled ? 'dI' : 'I')
}

// Coordinates stay stable when another group changes length. A single hit uses sub-index 0.
export function hitKeys(instrument: Instrument) {
	const keys: string[] = []
	instrument.noteLines.forEach((line, row) => line.forEach((group, beat) => {
		group.forEach((note, index) => {
			const hits = Array.isArray(note) ? note : [note]
			hits.forEach((hit, sub) => {
				if (hit) keys.push(`${row}:${beat}:${index}:${sub}`)
			})
		})
	}))
	return keys
}

export function pruneSticking(instrument: Instrument): Instrument {
	if (!instrument.sticking) return instrument
	const valid = new Set(hitKeys(instrument))
	const sticking = { ...instrument.sticking }
	for (const key of Object.keys(sticking)) {
		if (!valid.has(key)) delete sticking[key]
	}
	const result: Instrument = { ...instrument, sticking }
	if (!Object.keys(sticking).length) delete result.sticking
	return result
}

export function alternateHands(instrument: Instrument, first: 'D' | 'I' = 'D'): Instrument {
	const sticking: Record<string, Sticking> = {}
	hitKeys(instrument).forEach((key, index) => {
		const previous = instrument.sticking?.[key]
		const flam = previous === 'iD' || previous === 'dI'
		const side = index % 2 ? opposite[first] : first
		sticking[key] = withMordente(side, flam)
	})
	return { ...instrument, sticking }
}

const opposite: Record<Sticking, Sticking> = { D: 'I', I: 'D', iD: 'dI', dI: 'iD' }

export function invertHands(instrument: Instrument): Instrument {
	if (!instrument.sticking) return instrument
	const sticking = { ...instrument.sticking }
	for (const key of Object.keys(sticking)) sticking[key] = opposite[sticking[key]]
	return { ...instrument, sticking }
}

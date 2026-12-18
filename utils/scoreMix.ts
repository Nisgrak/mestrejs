import type { Section } from '@/stores/songStore'

export const scoreRate = 44100
export interface Stroke { time: number, url: string, volume: number }
export interface ScoreSettings {
	bpm: number
	delay: number
	volume: number
	sounds: (string | null)[][]
}

export function compileStrokes(section: Section, settings: ScoreSettings) {
	const events: Stroke[] = []
	for (const instrument of section.instruments) {
		let time = 0
		for (const [row, line] of instrument.noteLines.entries()) {
			for (const [beat, group] of line.entries()) {
				const noteMs = 60000 / settings.bpm / group.length
				for (const [index, note] of group.entries()) {
					const hits = Array.isArray(note) ? note : [note]
					const slotMs = noteMs / hits.length
					for (const [sub, hit] of hits.entries()) {
						const url = hit && settings.sounds[instrument.type]?.[hit]
						if (url && instrument.vol) {
							const hand = instrument.sticking?.[`${row}:${beat}:${index}:${sub}`]
							if (hand === 'iD' || hand === 'dI') {
								events.push({
									time: time - Math.min(settings.delay, slotMs / 3),
									url, volume: instrument.vol * settings.volume
								})
							}
							events.push({ time, url, volume: instrument.vol })
						}
						time += slotMs
					}
				}
			}
		}
	}
	return events.sort((a, b) => a.time - b.time)
}

export type MixJob =
	| { type: 'compile', sections: Section[], settings: ScoreSettings }
	| { type: 'mono', left: Float32Array, right?: Float32Array }
	| { type: 'render', events: Stroke[], samples: Map<string, Float32Array>, duration: number }

export function runMixJob(job: MixJob) {
	if (job.type === 'compile') return job.sections.map(section => compileStrokes(section, job.settings))
	if (job.type === 'mono') {
		const { left, right } = job
		if (right) {
			const mono = new Float32Array(left.length)
			for (let i = 0; i < mono.length; i++) mono[i] = (left[i] + right[i]) / 2
			return mono
		}
		return left
	}
	const output = new Float32Array(Math.ceil(scoreRate * job.duration / 1000) + 1)
	let offset = 0
	for (const block of mixBlocks(job.events, job.samples, output.length)) {
		output.set(block, offset)
		offset += block.length
	}
	return output
}

// Retain the tails of strokes crossing a block boundary, including overlapping sounds.
export function* mixBlocks(events: Stroke[], samples: Map<string, Float32Array>, frames: number) {
	const blockSize = 1152 * 32
	let first = 0
	for (let base = 0; base < frames; base += blockSize) {
		const block = new Float32Array(Math.min(blockSize, frames - base))
		for (let i = first; i < events.length; i++) {
			const { time, url, volume } = events[i]
			const offset = Math.round(time * scoreRate / 1000) - base
			if (offset >= block.length) break
			const sample = samples.get(url)!
			const end = Math.min(sample.length, block.length - offset)
			for (let j = Math.max(0, -offset); j < end; j++) block[offset + j] += sample[j] * volume
			if (i === first && offset + sample.length <= block.length) first++
		}
		yield block
	}
}

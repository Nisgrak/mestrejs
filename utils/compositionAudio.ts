import type { ArrangementItem, Section } from '@/stores/songStore'
import { createAudioContext, createOfflineAudioContext, decodeAudioData } from '@/utils/browserAudio'

interface AudioSongStore {
	instruments: Array<{
		possibleNotes: Array<{
			src?: string | string[]
		}>
	}>
}

interface BuildCompositionAudioOptions {
	decodeAudioContext?: AudioContext
	maxDurationMs?: number
	maxRenderedSections?: number
}

interface CompositionAudioRenderLimitOptions {
	maxDurationMs?: number
	maxRenderedSections?: number
}

export interface CompositionAudioRenderStats {
	totalDurationMs: number
	renderedSections: number
}

export const MAX_COMPOSITION_AUDIO_DURATION_MS = 5 * 60 * 1000
export const MAX_COMPOSITION_AUDIO_RENDERED_SECTIONS = 1000

export type CompositionAudioRenderLimitReason = 'duration' | 'rendered-sections'

export class CompositionAudioRenderLimitError extends Error {
	reason: CompositionAudioRenderLimitReason
	totalDurationMs: number
	maxDurationMs: number
	renderedSections: number
	maxRenderedSections: number

	constructor(reason: CompositionAudioRenderLimitReason, stats: CompositionAudioRenderStats, limits: Required<CompositionAudioRenderLimitOptions>) {
		const message = reason === 'duration'
			? `Composition audio duration ${stats.totalDurationMs}ms exceeds ${limits.maxDurationMs}ms`
			: `Composition audio rendered sections ${stats.renderedSections} exceeds ${limits.maxRenderedSections}`
		super(message)
		this.name = 'CompositionAudioRenderLimitError'
		this.reason = reason
		this.totalDurationMs = stats.totalDurationMs
		this.maxDurationMs = limits.maxDurationMs
		this.renderedSections = stats.renderedSections
		this.maxRenderedSections = limits.maxRenderedSections
	}
}

const sampleCache = new Map<string, AudioBuffer>()

export function normalizeCompositionAudioRepeats(repeats: number | undefined): number {
	const value = Number(repeats)
	if (!Number.isFinite(value)) {
		return 1
	}

	return Math.max(1, Math.floor(value))
}

export function getTimeOfNote(bpm: number, beatsPerBar: number, groups?: number) {
	return 60000 / bpm / (groups ?? beatsPerBar)
}

export function getMaxNote(section: Section): number {
	let maxNote = 0
	for (const instrument of section.instruments) {
		const lineNotes = instrument.noteLines.length * section.beat.beatsPerBar * section.beat.numOfGroups
		if (lineNotes > maxNote) {
			maxNote = lineNotes
		}
	}
	return maxNote
}

export function getSectionDurationMs(section: Section, bpm: number): number {
	return getTimeOfNote(bpm, section.beat.beatsPerBar) * getMaxNote(section)
}

export function getCompositionAudioRenderStats(arrangement: ArrangementItem[], sectionLibrary: Section[], bpm: number): CompositionAudioRenderStats {
	const sectionById = new Map(sectionLibrary.map((section) => [section.id, section]))
	let totalDurationMs = 0
	let renderedSections = 0

	for (const item of arrangement) {
		const section = sectionById.get(item.sectionId)
		if (!section) continue

		const repeats = normalizeCompositionAudioRepeats(item.repeats)
		renderedSections += repeats
		totalDurationMs += getSectionDurationMs(section, bpm) * repeats
	}

	return {
		totalDurationMs,
		renderedSections
	}
}

export function assertCanRenderCompositionAudio(
	arrangement: ArrangementItem[],
	sectionLibrary: Section[],
	bpm: number,
	options: CompositionAudioRenderLimitOptions = {}
): CompositionAudioRenderStats {
	const limits = {
		maxDurationMs: options.maxDurationMs ?? MAX_COMPOSITION_AUDIO_DURATION_MS,
		maxRenderedSections: options.maxRenderedSections ?? MAX_COMPOSITION_AUDIO_RENDERED_SECTIONS
	}
	const stats = getCompositionAudioRenderStats(arrangement, sectionLibrary, bpm)

	if (!Number.isFinite(stats.totalDurationMs) || stats.totalDurationMs > limits.maxDurationMs) {
		throw new CompositionAudioRenderLimitError('duration', stats, limits)
	}

	if (stats.renderedSections > limits.maxRenderedSections) {
		throw new CompositionAudioRenderLimitError('rendered-sections', stats, limits)
	}

	return stats
}

function getSampleUrl(noteIndex: number, instrumentType: number, songStore: AudioSongStore): string | null {
	const instrument = songStore.instruments[instrumentType]
	if (!instrument) return null

	const noteEntry = instrument.possibleNotes[noteIndex]
	const src = noteEntry?.src
	if (Array.isArray(src)) return src[0] ?? null
	if (typeof src === 'string') return src
	return null
}

async function decodeSample(url: string, decodeAudioContext?: AudioContext): Promise<AudioBuffer> {
	const cached = sampleCache.get(url)
	if (cached) {
		return cached
	}

	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Failed to fetch ${url}: ${response.status}`)
	}
	const arrayBuffer = await response.arrayBuffer()
	const decodeCtx = decodeAudioContext ?? createAudioContext()
	if (!decodeCtx) {
		throw new Error('AudioContext is not available')
	}
	const audioBuffer = await decodeAudioData(decodeCtx, arrayBuffer)
	if (!decodeAudioContext) {
		await decodeCtx.close()
	}
	sampleCache.set(url, audioBuffer)
	return audioBuffer
}

function collectSampleUrls(sections: Section[], songStore: AudioSongStore): string[] {
	const urls = new Set<string>()
	for (const section of sections) {
		for (const instrument of section.instruments) {
			for (const noteLine of instrument.noteLines) {
				for (const group of noteLine) {
					for (const note of group) {
						const noteIndices = Array.isArray(note) ? note : [note]
						for (const noteIndex of noteIndices) {
							if (noteIndex === 0) continue
							const url = getSampleUrl(noteIndex, instrument.type, songStore)
							if (url) urls.add(url)
						}
					}
				}
			}
		}
	}
	return [...urls]
}

function scheduleSample(
	offlineCtx: OfflineAudioContext,
	buffer: AudioBuffer,
	volume: number,
	startTimeSec: number
) {
	const source = offlineCtx.createBufferSource()
	source.buffer = buffer
	const gainNode = offlineCtx.createGain()
	gainNode.gain.value = volume
	source.connect(gainNode).connect(offlineCtx.destination)
	source.start(startTimeSec)
}

function scheduleSection(
	offlineCtx: OfflineAudioContext,
	section: Section,
	bpm: number,
	startTimeSec: number,
	sampleBuffers: Map<string, AudioBuffer>,
	songStore: AudioSongStore
) {
	for (const instrument of section.instruments) {
		let accTime = 0

		for (const noteLine of instrument.noteLines) {
			for (const group of noteLine) {
				const timeOfGroup = getTimeOfNote(bpm, section.beat.beatsPerBar, group.length)

				for (const note of group) {
					if (Array.isArray(note)) {
						const noteLong = timeOfGroup / note.length

						for (const subNote of note) {
							if (subNote !== 0) {
								const url = getSampleUrl(subNote, instrument.type, songStore)
								const buffer = url ? sampleBuffers.get(url) : undefined
								if (buffer) {
									scheduleSample(offlineCtx, buffer, instrument.vol, startTimeSec + accTime / 1000)
								}
							}
							accTime += noteLong
						}
					} else {
						if (note !== 0) {
							const url = getSampleUrl(note, instrument.type, songStore)
							const buffer = url ? sampleBuffers.get(url) : undefined
							if (buffer) {
								scheduleSample(offlineCtx, buffer, instrument.vol, startTimeSec + accTime / 1000)
							}
						}
						accTime += timeOfGroup
					}
				}
			}
		}
	}
}

export async function buildCompositionAudio(
	arrangement: ArrangementItem[],
	sectionLibrary: Section[],
	bpm: number,
	songStore: AudioSongStore,
	options: BuildCompositionAudioOptions = {}
): Promise<AudioBuffer> {
	const renderStats = assertCanRenderCompositionAudio(arrangement, sectionLibrary, bpm, options)
	const sectionById = new Map(sectionLibrary.map((s) => [s.id, s]))

	let totalDurationMs = renderStats.totalDurationMs

	if (totalDurationMs === 0) {
		totalDurationMs = getSectionDurationMs(sectionLibrary[0] || { id: '', name: '', instruments: [], beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 } }, bpm)
	}

	const sampleRate = 44100
	const totalDurationSec = totalDurationMs / 1000
	const offlineCtx = createOfflineAudioContext(1, Math.ceil(sampleRate * totalDurationSec) + 1, sampleRate)
	if (!offlineCtx) {
		throw new Error('OfflineAudioContext is not available')
	}

	const uniqueSections = [...new Set(arrangement.map((item) => sectionById.get(item.sectionId)).filter(Boolean))] as Section[]
	const urls = collectSampleUrls(uniqueSections, songStore)
	const sampleBuffers = new Map<string, AudioBuffer>()
	await Promise.all(
		urls.map(async (url) => {
			sampleBuffers.set(url, await decodeSample(url, options.decodeAudioContext))
		})
	)

	let currentTimeMs = 0
	for (const item of arrangement) {
		const section = sectionById.get(item.sectionId)
		if (!section) continue
		const repeats = normalizeCompositionAudioRepeats(item.repeats)
		const sectionDurationMs = getSectionDurationMs(section, bpm)

		for (let r = 0; r < repeats; r++) {
			scheduleSection(offlineCtx, section, bpm, currentTimeMs / 1000, sampleBuffers, songStore)
			currentTimeMs += sectionDurationMs
		}
	}

	return offlineCtx.startRendering()
}

import type { ArrangementItem, Section } from '@/stores/songStore'
import { createOfflineAudioContext, decodeAudioData } from '@/utils/browserAudio'

import { scoreRate as sampleRate, type Stroke } from './scoreMix'
import { mixInWorker } from './scoreWorker'
import { getPlayedDurationMs, getSectionWindow } from './sectionCut'

interface AudioSongStore {
	flamVolume?: number
	flamDelay?: number
	instruments: Array<{
		possibleNotes: Array<{
			src?: string | string[]
		}>
	}>
}

interface BuildCompositionAudioOptions {
	live?: boolean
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

const sampleCache = new Map<string, Promise<Float32Array>>()
let decoder: OfflineAudioContext | null = null

function getDecoder() {
	decoder ??= createOfflineAudioContext(1, 1, sampleRate)
	if (!decoder) throw new Error('OfflineAudioContext is not available')
	return decoder
}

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
		totalDurationMs += getPlayedDurationMs(section, bpm, repeats)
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

async function loadMonoSample(url: string) {
	const response = await fetch(url)
	if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`)
	const buffer = await decodeAudioData(getDecoder(), await response.arrayBuffer())
	return mixInWorker({
		type: 'mono', left: buffer.getChannelData(0),
		right: buffer.numberOfChannels === 2 ? buffer.getChannelData(1) : undefined
	})
}

function decodeSample(url: string) {
	let pending = sampleCache.get(url)
	if (!pending) {
		pending = loadMonoSample(url).catch(error => {
			sampleCache.delete(url)
			throw error
		})
		sampleCache.set(url, pending)
	}
	return pending
}

export function preloadScoreSamples(sections: Section[], songStore: AudioSongStore) {
	// Playback retries failed downloads and reports any remaining errors.
	return Promise.allSettled(collectSampleUrls(sections, songStore).map(decodeSample))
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

// Keep only timing data for unchanged sections. Samples are shared by all instances.
const plans = new WeakMap<Section, { key: string, events: Stroke[] }>()

export async function prepareScore(
	arrangement: ArrangementItem[], sectionLibrary: Section[], bpm: number, songStore: AudioSongStore,
	options: BuildCompositionAudioOptions = {}
) {
	const timeline = arrangement.map(({ id, sectionId, repeats }) => ({ id, sectionId, repeats }))
	const { totalDurationMs } = assertCanRenderCompositionAudio(timeline, sectionLibrary, bpm, options)
	const settings = {
		live: options.live, bpm, delay: songStore.flamDelay ?? 25, volume: (songStore.flamVolume ?? 40) / 100,
		sounds: songStore.instruments.map((instrument, type) =>
			instrument.possibleNotes.map((_, note) => getSampleUrl(note, type, songStore)))
	}
	const byId = new Map(sectionLibrary.map(section => [section.id, section]))
	const selected = new Set(timeline.map(item => item.sectionId))
	const changed: Section[] = []
	const settingsKey = JSON.stringify(settings)
	const keys: string[] = []
	const compiled = new Map<string, Stroke[]>()
	for (const id of selected) {
		const section = byId.get(id)
		if (!section) continue
		const snapshot = JSON.stringify(section)
		const key = settingsKey + snapshot
		const cached = plans.get(section)
		if (cached?.key === key) compiled.set(id, cached.events)
		else {
			keys.push(key)
			// Snapshot reactive data before passing it to the worker.
			changed.push(JSON.parse(snapshot))
		}
	}
	if (changed.length) {
		const results = await mixInWorker({ type: 'compile', sections: changed, settings })
		changed.forEach(({ id }, index) => {
			compiled.set(id, results[index])
			plans.set(byId.get(id)!, { key: keys[index], events: results[index] })
		})
	}

	let offset = 0
	const events: Stroke[] = []
	for (const item of timeline) {
		const strokes = compiled.get(item.sectionId)
		if (!strokes) continue
		const section = byId.get(item.sectionId)!
		const repeats = normalizeCompositionAudioRepeats(item.repeats)
		for (let i = 0; i < repeats; i++) {
			const { fromMs, toMs } = getSectionWindow(section, bpm, i, repeats)
			for (const { at, ...stroke } of strokes) {
				const beat = at ?? stroke.time
				if (beat >= fromMs && beat < toMs) events.push({ ...stroke, time: stroke.time - fromMs + offset })
			}
			offset += toMs - fromMs
		}
	}
	events.sort((a, b) => a.time - b.time)
	const pickup = Math.max(0, -(events[0]?.time ?? 0))
	for (const event of events) event.time += pickup
	const samples = new Map<string, Float32Array>()
	const urls = new Set(events.map(event => event.url))
	await Promise.all([...urls].map(async url => samples.set(url, await decodeSample(url))))
	return { events, samples, pickup, duration: totalDurationMs }
}

export async function buildCompositionAudio(
	arrangement: ArrangementItem[], sectionLibrary: Section[], bpm: number, songStore: AudioSongStore,
	options: BuildCompositionAudioOptions = {}
) {
	const score = await prepareScore(arrangement, sectionLibrary, bpm, songStore, options)
	const pcm = await mixInWorker({ type: 'render', ...score, duration: score.duration + score.pickup })
	const buffer = getDecoder().createBuffer(1, pcm.length, sampleRate)
	buffer.getChannelData(0).set(pcm)
	return buffer
}

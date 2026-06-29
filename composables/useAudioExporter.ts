import { ref } from 'vue'
import { Mp3Encoder } from '@breezystack/lamejs'
import type { ArrangementItem, Section } from '@/stores/songStore'

const sampleCache = new Map<string, AudioBuffer>()

function getTimeOfNote(bpm: number, beatsPerBar: number, groups?: number) {
	return 60000 / bpm / (groups ?? beatsPerBar)
}

function getMaxNote(section: Section): number {
	let maxNote = 0
	for (const instrument of section.instruments) {
		const lineNotes = instrument.noteLines.length * section.beat.beatsPerBar * section.beat.numOfGroups
		if (lineNotes > maxNote) {
			maxNote = lineNotes
		}
	}
	return maxNote
}

function getSectionDurationMs(section: Section, bpm: number): number {
	return getTimeOfNote(bpm, section.beat.beatsPerBar) * getMaxNote(section)
}

function getSampleUrl(noteIndex: number, instrumentType: number, songStore: ReturnType<typeof useSongStore>): string | null {
	const instrument = songStore.instruments[instrumentType]
	if (!instrument) return null

	const noteEntry = instrument.possibleNotes[noteIndex]
	if (!noteEntry || !('howls' in noteEntry)) return null

	const howl = (noteEntry as any).howls
	if (!howl) return null

	// Howler mutates _src from array to string after loading
	const src = howl._src
	if (Array.isArray(src)) return src[0] ?? null
	if (typeof src === 'string') return src
	return null
}

async function decodeSample(url: string): Promise<AudioBuffer> {
	const cached = sampleCache.get(url)
	if (cached) {
		return cached
	}

	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Failed to fetch ${url}: ${response.status}`)
	}
	const arrayBuffer = await response.arrayBuffer()
	const decodeCtx = new AudioContext()
	const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer)
	await decodeCtx.close()
	sampleCache.set(url, audioBuffer)
	return audioBuffer
}

function collectSampleUrls(sections: Section[], songStore: ReturnType<typeof useSongStore>): string[] {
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

function scheduleSection(
	offlineCtx: OfflineAudioContext,
	section: Section,
	bpm: number,
	startTimeSec: number,
	sampleBuffers: Map<string, AudioBuffer>,
	songStore: ReturnType<typeof useSongStore>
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
									const source = offlineCtx.createBufferSource()
									source.buffer = buffer
									const gainNode = offlineCtx.createGain()
									gainNode.gain.value = instrument.vol
									source.connect(gainNode).connect(offlineCtx.destination)
									source.start(startTimeSec + accTime / 1000)
								}
							}
							accTime += noteLong
						}
					} else {
						if (note !== 0) {
							const url = getSampleUrl(note, instrument.type, songStore)
							const buffer = url ? sampleBuffers.get(url) : undefined
							if (buffer) {
								const source = offlineCtx.createBufferSource()
								source.buffer = buffer
								const gainNode = offlineCtx.createGain()
								gainNode.gain.value = instrument.vol
								source.connect(gainNode).connect(offlineCtx.destination)
								source.start(startTimeSec + accTime / 1000)
							}
						}
						accTime += timeOfGroup
					}
				}
			}
		}
	}
}

async function buildCompositionAudio(
	arrangement: ArrangementItem[],
	sectionLibrary: Section[],
	bpm: number,
	songStore: ReturnType<typeof useSongStore>
): Promise<AudioBuffer> {
	const sectionById = new Map(sectionLibrary.map((s) => [s.id, s]))

	let totalDurationMs = 0
	for (const item of arrangement) {
		const section = sectionById.get(item.sectionId)
		if (!section) continue
		const repeats = Math.max(1, Math.floor(item.repeats || 1))
		totalDurationMs += getSectionDurationMs(section, bpm) * repeats
	}

	if (totalDurationMs === 0) {
		totalDurationMs = getSectionDurationMs(sectionLibrary[0] || { id: '', name: '', instruments: [], beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 } }, bpm)
	}

	const sampleRate = 44100
	const totalDurationSec = totalDurationMs / 1000
	const offlineCtx = new OfflineAudioContext(1, Math.ceil(sampleRate * totalDurationSec) + 1, sampleRate)

	const uniqueSections = [...new Set(arrangement.map((item) => sectionById.get(item.sectionId)).filter(Boolean))] as Section[]
	const urls = collectSampleUrls(uniqueSections, songStore)
	const sampleBuffers = new Map<string, AudioBuffer>()
	await Promise.all(
		urls.map(async (url) => {
			sampleBuffers.set(url, await decodeSample(url))
		})
	)

	let currentTimeMs = 0
	for (const item of arrangement) {
		const section = sectionById.get(item.sectionId)
		if (!section) continue
		const repeats = Math.max(1, Math.floor(item.repeats || 1))
		const sectionDurationMs = getSectionDurationMs(section, bpm)

		for (let r = 0; r < repeats; r++) {
			scheduleSection(offlineCtx, section, bpm, currentTimeMs / 1000, sampleBuffers, songStore)
			currentTimeMs += sectionDurationMs
		}
	}

	return offlineCtx.startRendering()
}

function floatTo16BitPCM(float32Array: Float32Array): Int16Array {
	const int16 = new Int16Array(float32Array.length)
	for (let i = 0; i < float32Array.length; i++) {
		const s = Math.max(-1, Math.min(1, float32Array[i]))
		int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
	}
	return int16
}

function encodeToMp3(audioBuffer: AudioBuffer): Blob {
	const channelData = audioBuffer.getChannelData(0)
	const samples = floatTo16BitPCM(channelData)

	const encoder = new Mp3Encoder(1, audioBuffer.sampleRate, 128)
	const mp3Data: ArrayBuffer[] = []
	const blockSize = 1152

	for (let i = 0; i < samples.length; i += blockSize) {
		const chunk = samples.subarray(i, i + blockSize)
		const mp3buf = encoder.encodeBuffer(chunk)
		if (mp3buf.length > 0) {
			mp3Data.push(mp3buf.buffer.slice(mp3buf.byteOffset, mp3buf.byteOffset + mp3buf.byteLength) as ArrayBuffer)
		}
	}

	const lastChunk = encoder.flush()
	if (lastChunk.length > 0) {
		mp3Data.push(lastChunk.buffer.slice(lastChunk.byteOffset, lastChunk.byteOffset + lastChunk.byteLength) as ArrayBuffer)
	}

	return new Blob(mp3Data, { type: 'audio/mp3' })
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement('a')
	a.href = url
	a.download = filename
	a.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useAudioExporter() {
	const isExporting = ref(false)
	const songStore = useSongStore()

	async function exportComposition(arrangement: ArrangementItem[], sectionLibrary: Section[], bpm: number, songName: string) {
		isExporting.value = true

		try {
			const audioBuffer = await buildCompositionAudio(arrangement, sectionLibrary, bpm, songStore)
			const blob = encodeToMp3(audioBuffer)
			const filename = `${songName || 'composicion'}.mp3`
			downloadBlob(blob, filename)
		} finally {
			isExporting.value = false
		}
	}

	return { exportComposition, isExporting }
}

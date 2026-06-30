import { ref } from 'vue'
import { Mp3Encoder } from '@breezystack/lamejs'
import type { ArrangementItem, Section } from '@/stores/songStore'
import { buildCompositionAudio } from '@/utils/compositionAudio'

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

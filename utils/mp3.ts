import { Mp3Encoder } from '@breezystack/lamejs'
import type { prepareScore } from './compositionAudio'
import { mixBlocks, scoreRate } from './scoreMix'

function floatTo16BitPCM(float32Array: Float32Array): Int16Array {
	const int16 = new Int16Array(float32Array.length)
	for (let i = 0; i < float32Array.length; i++) {
		const s = Math.max(-1, Math.min(1, float32Array[i]))
		int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
	}
	return int16
}

export function encodeToMp3(score: Awaited<ReturnType<typeof prepareScore>>) {
	const encoder = new Mp3Encoder(1, scoreRate, 128)
	const parts: ArrayBuffer[] = []
	const frames = Math.ceil(scoreRate * (score.duration + score.pickup) / 1000) + 1
	for (const block of mixBlocks(score.events, score.samples, frames)) {
		const pcm = floatTo16BitPCM(block)
		for (let i = 0; i < pcm.length; i += 1152) {
			const bytes = encoder.encodeBuffer(pcm.subarray(i, i + 1152))
			if (bytes.length) parts.push(new Uint8Array(bytes).buffer)
		}
	}
	parts.push(new Uint8Array(encoder.flush()).buffer)
	return new Blob(parts, { type: 'audio/mpeg' })
}

import type { prepareScore } from './compositionAudio'
import { scoreRate } from './scoreMix'

type Score = Awaited<ReturnType<typeof prepareScore>>
const buffers = new WeakMap<Float32Array, AudioBuffer>()

// Schedule against the audio clock. The timer only refills the queue, never times a hit.
export function startScorePlayback(context: AudioContext, score: Score, repeat: boolean, ended: () => void) {
	const samples = new Map<string, AudioBuffer>()
	for (const [url, pcm] of score.samples) {
		let buffer = buffers.get(pcm)
		if (!buffer) {
			buffer = context.createBuffer(1, pcm.length, scoreRate)
			buffer.getChannelData(0).set(pcm)
			buffers.set(pcm, buffer)
		}
		samples.set(url, buffer)
	}
	const start = context.currentTime + 0.04
	const duration = score.duration / 1000
	const active = new Map<AudioBufferSourceNode, number>()
	let cycle = 0
	let index = 0
	let stopped = false
	let lastCycle = repeat ? Infinity : 0
	const downbeat = start + score.pickup / 1000

	function refill() {
		if (stopped || duration <= 0) return
		const now = context.currentTime
		if (now >= downbeat + (lastCycle + 1) * duration) {
			stop()
			ended()
			return
		}
		while (cycle <= lastCycle && score.events.length) {
			const event = score.events[index]
			const time = start + cycle * duration + event.time / 1000
			if (time > now + 4) break
			const sample = samples.get(event.url)!
			const late = Math.max(0, now - time)
			if (late < sample.duration) {
				const source = context.createBufferSource()
				source.buffer = sample
				const gain = context.createGain()
				gain.gain.value = event.volume
				source.connect(gain).connect(context.destination)
				active.set(source, cycle)
				source.onended = () => {
					active.delete(source)
					source.disconnect()
					gain.disconnect()
				}
				source.start(Math.max(time, now), late)
			}
			if (++index === score.events.length) {
				index = 0
				cycle++
			}
		}
	}

	function stop() {
		stopped = true
		clearInterval(timer)
		for (const source of active.keys()) source.stop()
		active.clear()
	}

	const timer = setInterval(refill, 250)
	refill()
	return {
		downbeat, stop,
		set loop(value: boolean) {
			lastCycle = value ? Infinity : Math.max(0, Math.floor((context.currentTime - downbeat) / duration))
			for (const [source, scheduledCycle] of active) {
				if (scheduledCycle > lastCycle) source.stop()
			}
			if (cycle > lastCycle) {
				cycle = lastCycle + 1
				index = 0
			}
			refill()
		}
	}
}

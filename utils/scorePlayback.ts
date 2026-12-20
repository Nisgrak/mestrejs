import type { prepareScore } from './compositionAudio'
import type { Section } from '@/stores/songStore'
import { channelId, chokeFadeMs, scoreRate } from './scoreMix'

export function mixerLevels(sections: Section[], solos: Record<string, string>, excluded: Record<string, string> = {}) {
	const levels = new Map<string, number>()
	for (const section of sections) {
		const solo = solos[section.id]
		for (const track of section.instruments) {
			const muted = solo ? track.id !== solo : excluded[section.id] === track.id
			levels.set(channelId(section.id, track.id), muted ? 0 : track.vol)
		}
	}
	return levels
}

type Score = Awaited<ReturnType<typeof prepareScore>>
const buffers = new WeakMap<Float32Array, AudioBuffer>()

// Schedule against the audio clock. The timer only refills the queue, never times a hit.
export function startScorePlayback(context: AudioContext, score: Score, repeat: boolean, ended: () => void, levels = new Map<string, number>()) {
	const channels = new Map<string, GainNode>()
	function output(id?: string) {
		if (!id) return context.destination
		let channel = channels.get(id)
		if (!channel) {
			channel = context.createGain()
			channel.gain.value = levels.get(id) ?? 0
			channel.connect(context.destination)
			channels.set(id, channel)
		}
		return channel
	}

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
	// Last stroke scheduled on each track, faded out when the next one starts.
	const ringing = new Map<string, { gain: GainNode, volume: number, at: number }>()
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
				source.connect(gain).connect(output(event.channel))
				active.set(source, cycle)
				source.onended = () => {
					active.delete(source)
					source.disconnect()
					gain.disconnect()
				}
				const at = Math.max(time, now)
				source.start(at, late)
				if (event.voice) {
					const previous = ringing.get(event.voice)
					if (previous && at > previous.at) {
						previous.gain.gain.setValueAtTime(previous.volume, at)
						previous.gain.gain.linearRampToValueAtTime(0, at + chokeFadeMs / 1000)
					}
					ringing.set(event.voice, { gain, volume: event.volume, at })
				}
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
		ringing.clear()
		for (const channel of channels.values()) channel.disconnect()
		channels.clear()
	}

	const timer = setInterval(refill, 250)
	refill()
	return {
		downbeat, stop,
		setLevels(next: Map<string, number>) {
			levels = next
			for (const [id, channel] of channels) {
				channel.gain.setTargetAtTime(levels.get(id) ?? 0, context.currentTime, .005)
			}
		},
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

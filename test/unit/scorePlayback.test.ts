import { expect, it, vi } from 'vitest'
import { startScorePlayback } from '@/utils/scorePlayback'

it('programa por adelantado, reutiliza la muestra y cancela la cola al parar', () => {
	vi.useFakeTimers()
	try {
		const start = vi.fn()
		const stop = vi.fn()
		const context = {
			currentTime: 1,
			createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(2), duration: .1 })),
			createGain: () => ({ gain: {}, connect: vi.fn() }),
			createBufferSource: () => ({ start, stop, connect: (gain: unknown) => gain })
		}
		const samples = new Map([['a', Float32Array.of(1, 0)]])
		const events = [0, 25, 5000].map(time => ({ time, url: 'a', volume: 1 }))
		const playback = startScorePlayback(context as unknown as AudioContext,
			{ samples, events, duration: 6000, pickup: 25 }, true, vi.fn())
		expect(playback.downbeat).toBeCloseTo(1.065)
		expect(start).toHaveBeenCalledTimes(2)
		context.currentTime = 3.5
		vi.advanceTimersByTime(250)
		expect(start).toHaveBeenCalledTimes(5)
		expect(context.createBuffer).toHaveBeenCalledTimes(1)
		playback.loop = false
		expect(stop).toHaveBeenCalledTimes(2)
		playback.stop()
		vi.advanceTimersByTime(6000)
		expect(start).toHaveBeenCalledTimes(5)
	} finally {
		vi.useRealTimers()
	}
})

it('mantiene los sonidos superpuestos entre bloques de exportación', async () => {
	const { mixBlocks, scoreRate } = await import('@/utils/scoreMix')
	const boundary = 1152 * 32
	const events = [boundary - 2, boundary].map(frame => ({ time: frame * 1000 / scoreRate, url: 'a', volume: .5 }))
	const blocks = [...mixBlocks(events, new Map([['a', Float32Array.of(1, 1, 1, 1)]]), boundary + 5)]
	expect([...blocks[0].slice(-2)]).toEqual([.5, .5])
	expect([...blocks[1]]).toEqual([1, 1, .5, .5, 0])
})

it('mantiene canales independientes al aislar una pista y conserva la mezcla de exportación', async () => {
	const { mixerLevels } = await import('@/utils/scorePlayback')
	const { compileStrokes } = await import('@/utils/scoreMix')
	const sections = ['a', 'b'].map(id => ({
		id, name: id, beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: ['x', 'y'].map((key, index) => ({
			id: key, type: 0, alias: key, lines: 1, vol: index ? .4 : .8, noteLines: [[[1]]]
		}))
	}))
	const settings = { bpm: 90, volume: .5, delay: 25, sounds: [[null, 'sample']] }
	const levels = mixerLevels(sections, { a: 'y' })
	const live = sections.flatMap(section => compileStrokes(section, { ...settings, live: true }))
	expect(live.map(hit => levels.get(hit.channel!))).toEqual([0, .4, .8, .4])
	const minus = mixerLevels(sections, {}, { a: 'y' })
	expect(live.map(hit => minus.get(hit.channel!))).toEqual([.8, 0, .8, .4])
	expect(compileStrokes(sections[0], settings).map(hit => hit.volume)).toEqual([.8, .4])
	sections[0].instruments[0].vol = 0
	expect(compileStrokes(sections[0], settings)).toHaveLength(1)
	expect(compileStrokes(sections[0], { ...settings, live: true })).toHaveLength(2)
})

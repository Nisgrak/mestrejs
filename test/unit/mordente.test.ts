import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Instrument, Section } from '@/stores/songStore'
import { buildCompositionAudio, preloadScoreSamples, prepareScore } from '@/utils/compositionAudio'

vi.mock('@/utils/browserAudio', () => ({
	decodeAudioData: async () => ({ numberOfChannels: 1, getChannelData: () => Float32Array.of(1) }),
	createOfflineAudioContext: () => ({
		createBuffer: (_channels: number, length: number, sampleRate: number) => {
			const samples = new Float32Array(length)
			return { sampleRate, getChannelData: () => samples }
		}
	})
}))

function strokes(buffer: AudioBuffer) {
	const events: number[][] = []
	buffer.getChannelData(0).forEach((value, frame) => {
		if (value) events.push([Number((frame * 1000 / buffer.sampleRate).toFixed(1)), Number(value.toFixed(3))])
	})
	return events
}

async function render(sticking?: Instrument['sticking'], repeats = 1) {
	vi.stubGlobal('fetch', async () => new Response('sample'))
	const section: Section = {
		id: 'a', name: 'Prueba', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: [{
			id: 'c', type: 0, alias: 'Caixa', lines: 1, vol: 0.5,
			noteLines: [[[1, 0, [1, 1], 1]]], sticking
		}]
	}
	return buildCompositionAudio([{ id: 'r', sectionId: 'a', repeats }], [section], 120,
		{ instruments: [{ possibleNotes: [{}, { src: '/sample' }] }] })
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('Mordente', () => {
	it('conserva los golpes originales sin digitación', async () => {
		const buffer = await render()
		expect(strokes(buffer)).toEqual([[0, .5], [250, .5], [312.5, .5], [375, .5]])
	})

	it('anticipa el golpe suave de una subdivisión sin desplazar el principal', async () => {
		const buffer = await render({ '0:0:0:0': 'D', '0:0:1:0': 'dI', '0:0:2:1': 'iD' })
		expect(strokes(buffer)).toEqual([[0, .5], [250, .5], [291.7, .2], [312.5, .5], [375, .5]])
	})

	it('incluye la entrada en el primer pulso y respeta el periodo al repetir', async () => {
		const buffer = await render({ '0:0:0:0': 'dI' }, 2)
		expect(strokes(buffer).slice(0, 2)).toEqual([[0, .2], [25, .5]])
		expect(strokes(buffer).slice(5, 7)).toEqual([[500, .2], [525, .5]])

	})
})

it('reintenta la precarga fallida y comparte la muestra entre pistas simultáneas', async () => {
	const fetch = vi.fn().mockRejectedValueOnce(new Error('sin conexión'))
		.mockResolvedValueOnce(new Response('sample'))
	vi.stubGlobal('fetch', fetch)
	const track: Instrument = { id: 'a', alias: 'A', lines: 1, type: 0, vol: .5, noteLines: [[[1]]] }
	const section: Section = {
		id: 's', name: 'S', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: [track, { ...track, id: 'b', vol: .25 }]
	}
	const store = { instruments: [{ possibleNotes: [{}, { src: '/mix' }] }] }
	await preloadScoreSamples([section], store)
	const preload = preloadScoreSamples([section], store)
	const result = await buildCompositionAudio([{ id: 'a', sectionId: 's', repeats: 1 }], [section], 120, store)
	await preload
	expect(fetch).toHaveBeenCalledTimes(2)
	expect(strokes(result)).toEqual([[0, .75]])
})

it('aplica los ajustes y solo vuelve a preparar la sección editada', async () => {
	vi.stubGlobal('fetch', async () => new Response('sample'))
	const sections: Section[] = ['x', 'y'].map(id => ({
		id, name: id, beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: [{ id, alias: id, type: 0, lines: 1, vol: 1, noteLines: [[[1]]], sticking: { '0:0:0:0': 'iD' } }]
	}))
	const arrangement = sections.map(({ id }) => ({ id, sectionId: id, repeats: 1 }))
	const store = { flamVolume: 30, flamDelay: 18, instruments: [{ possibleNotes: [{}, { src: '/test' }] }] }
	const worker = vi.spyOn(await import('@/utils/scoreWorker'), 'mixInWorker')
	try {
		const score = await prepareScore(arrangement, sections, 120, store)
		expect(score.pickup).toBe(18)
		expect(score.events.map(e => [e.time, e.volume])).toEqual([[0, .3], [18, 1], [500, .3], [518, 1]])
		worker.mockClear()
		sections[1].instruments[0].vol = .5
		await prepareScore(arrangement, sections, 120, store)
		expect(worker).toHaveBeenCalledTimes(1)
		expect(worker).toHaveBeenCalledWith(expect.objectContaining({ sections: [expect.objectContaining({ id: 'y' })] }))
	} finally {
		worker.mockRestore()
	}
})

it('mantiene los silencios al inicio, entre repeticiones y hasta el final de la composición', async () => {
	vi.stubGlobal('fetch', async () => new Response('sample'))
	const sections: Section[] = ['silencio', 'golpe'].map(id => ({
		id, name: id, beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: [{
			id, alias: id, type: 0, lines: 1, vol: 1,
			noteLines: [[[0, id === 'golpe' ? 1 : 0, 0, 0]]]
		}]
	}))
	const arrangement = [
		{ id: 'inicio', sectionId: 'silencio', repeats: 1 },
		{ id: 'centro', sectionId: 'golpe', repeats: 2 },
		{ id: 'final', sectionId: 'silencio', repeats: 1 }
	]
	const buffer = await buildCompositionAudio(arrangement, sections, 120,
		{ instruments: [{ possibleNotes: [{}, { src: '/silencios' }] }] })
	// Cada sección dura 500 ms y el golpe cae en la segunda semicorchea.
	expect(strokes(buffer)).toEqual([[625, 1], [1125, 1]])
	expect(buffer.getChannelData(0).length / buffer.sampleRate).toBeCloseTo(2, 3)
})

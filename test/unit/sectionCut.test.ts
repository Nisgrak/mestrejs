import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Section } from '@/stores/songStore'
import { assertCanRenderCompositionAudio, prepareScore } from '@/utils/compositionAudio'
import { getSectionCut, getSectionWindow, isCutPulse } from '@/utils/sectionCut'

vi.mock('@/utils/browserAudio', () => ({
	decodeAudioData: async () => ({ numberOfChannels: 1, getChannelData: () => Float32Array.of(1) }),
	createOfflineAudioContext: () => ({})
}))

const pulse = [1, 0, 0, 0]
function section(cut?: Section['cut'], rows = 1): Section {
	return {
		id: 'a', name: 'Corte', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, cut,
		instruments: [{
			id: 'c', type: 0, alias: 'Caixa', lines: rows, vol: 1,
			noteLines: Array.from({ length: rows }, () => [pulse, pulse, pulse, pulse]),
			sticking: { '0:2:0:0': 'iD' }
		}]
	}
}
const store = { instruments: [{ possibleNotes: [{}, { src: '/sample' }] }] }

afterEach(() => vi.unstubAllGlobals())

describe('Corte de sección', () => {
	it('las secciones antiguas no tienen corte', () => {
		expect(getSectionCut(section())).toMatchObject({ start: 0, end: 0 })
		expect(getSectionWindow(section(), 120)).toEqual({ fromMs: 0, toMs: 2000 })
	})

	it('ignora cortes fuera de rango o que dejarían la sección vacía', () => {
		expect(getSectionCut(section({ start: 9, end: -2 }))).toMatchObject({ start: 3, end: 0 })
		expect(getSectionCut(section({ start: 2, end: 2 }))).toMatchObject({ start: 0, end: 0 })
		expect(getSectionCut(section({ start: 2, end: 2 }, 2))).toMatchObject({ start: 2, end: 2 })
	})

	it('marca los pulsos recortados del primer y último compás', () => {
		const cut = getSectionCut(section({ start: 1, end: 2 }, 2))
		expect([0, 1, 2, 3].map(g => isCutPulse(cut, 0, g))).toEqual([true, false, false, false])
		expect([0, 1, 2, 3].map(g => isCutPulse(cut, 1, g))).toEqual([false, false, true, true])
	})

	it('recorta el principio solo la primera vez y el final solo la última', async () => {
		vi.stubGlobal('fetch', async () => new Response('sample'))
		const cut = section({ start: 2, end: 1 })
		expect(assertCanRenderCompositionAudio([{ id: 'r', sectionId: 'a', repeats: 2 }], [cut], 120).totalDurationMs).toBe(2500)
		const score = await prepareScore([{ id: 'r', sectionId: 'a', repeats: 2 }], [cut], 120, store)
		expect(score.duration).toBe(2500)
		// The flam on pulse 3 keeps its grace note even though it sounds just before the cut.
		expect(score.events.map(event => Math.round(event.time - score.pickup))).toEqual([-25, 0, 500, 1000, 1500, 1975, 2000])
	})

	it('la sección siguiente entra justo donde termina la recortada', async () => {
		vi.stubGlobal('fetch', async () => new Response('sample'))
		const next = { ...section({ start: 3 }), id: 'b' }
		const score = await prepareScore([{ id: 'r', sectionId: 'a', repeats: 1 }, { id: 's', sectionId: 'b', repeats: 1 }],
			[section({ end: 1 }), next], 120, store)
		expect(score.duration).toBe(2000)
		expect(score.events.filter(event => !event.volume || event.volume === 1).map(event => Math.round(event.time - score.pickup)))
			.toEqual([0, 500, 1000, 1500])
	})
})

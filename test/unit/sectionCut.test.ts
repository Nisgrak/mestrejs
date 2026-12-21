import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Section } from '@/stores/songStore'
import { assertCanRenderCompositionAudio, prepareScore } from '@/utils/compositionAudio'
import { getPlayedDurationMs, getRowMeter, getRowPulses, getSectionCut, getSectionWindow, isCutPulse } from '@/utils/sectionCut'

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

describe('Compás por fila', () => {
	// 4/4, 2/4 and 5/4 bars in one 4/4 section, from the score importer.
	const mixed = (cut?: Section['cut']): Section => ({
		id: 'm', name: 'Mixta', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, cut,
		instruments: [{
			id: 'c', type: 0, alias: 'Caixa', lines: 3, vol: 1,
			noteLines: [
				[[1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0]],
				[[1, 0, 0, 0], [1, 0, 0, 0]],
				[[1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0]]
			]
		}]
	})

	it('cada fila dura sus propios pulsos', () => {
		expect(getRowPulses(mixed())).toEqual([4, 2, 5])
		expect(getSectionCut(mixed())).toMatchObject({ rows: 3, total: 11 })
		expect(Math.round(getPlayedDurationMs(mixed(), 90))).toBe(7333)
	})

	it('los golpes caen en el pulso de su fila', async () => {
		vi.stubGlobal('fetch', async () => new Response('sample'))
		const score = await prepareScore([{ id: 'r', sectionId: 'm', repeats: 1 }], [mixed()], 90, store)
		expect(Math.round(score.duration)).toBe(7333)
		expect(score.events.map(event => Math.round(event.time - score.pickup))).toEqual([0, 1333, 2667, 3333, 4000, 5333, 6667])
	})

	it('el corte usa los pulsos de la primera y la última fila', () => {
		const cut = getSectionCut(mixed({ start: 3, end: 1 }))
		expect(Math.round(getPlayedDurationMs(mixed({ start: 3, end: 1 }), 90))).toBe(4667)
		expect([0, 1, 2, 3].map(g => isCutPulse(cut, 0, g))).toEqual([true, true, true, false])
		expect([0, 1].map(g => isCutPulse(cut, 1, g))).toEqual([false, false])
		expect([0, 1, 2, 3, 4].map(g => isCutPulse(cut, 2, g))).toEqual([false, false, false, false, true])
		expect(getSectionCut(mixed({ end: 4 }))).toMatchObject({ end: 4 })
		expect(getSectionCut(mixed({ end: 5 }))).toMatchObject({ end: 4 })
	})

	it('nombra el compás de cada fila', () => {
		const section = mixed()
		expect([4, 2, 5].map((pulses, row) => getRowMeter(section, pulses, row))).toEqual(['4/4', '2/4', '5/4'])
		expect(getRowMeter({ ...section, rowBeatNames: [null, '2/2'] }, 2, 1)).toBe('2/2')
		expect(getRowMeter({ beat: { name: '6/8', beatsPerBar: 6, numOfGroups: 2 } }, 3, 0)).toBe('9/8')
	})
})

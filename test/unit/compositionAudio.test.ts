import { afterEach, expect, it, vi } from 'vitest'
import type { Section } from '@/stores/songStore'
import { assertCanRenderCompositionAudio, prepareScore } from '@/utils/compositionAudio'

const section: Section = {
	id: 'intro', name: 'Intro', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 },
	instruments: [{
		id: 'a', type: 0, alias: 'Alfaia', lines: 1, vol: 1,
		noteLines: [[[1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]]
	}]
}

function block(repeats: number, sectionId = section.id) {
	return { id: 'block-' + sectionId, sectionId, repeats }
}

afterEach(() => vi.unstubAllGlobals())

it('acepta exactamente cinco minutos e ignora las referencias eliminadas', () => {
	expect(assertCanRenderCompositionAudio([block(150), block(900, 'missing')], [section], 120))
		.toEqual({ totalDurationMs: 300000, renderedSections: 150 })
})

it.each([
	{ repeats: 151, options: {}, reason: 'duration' },
	{ repeats: 150, options: { maxDurationMs: 299999 }, reason: 'duration' },
	{ repeats: 1001, options: { maxDurationMs: Infinity }, reason: 'rendered-sections' }
])('rechaza $repeats repeticiones por $reason antes de descargar audio', async ({ repeats, options, reason }) => {
	const fetch = vi.fn()
	vi.stubGlobal('fetch', fetch)
	const store = { instruments: [{ possibleNotes: [{}, { src: '/intro.mp3' }] }] }
	await expect(prepareScore([block(repeats)], [section], 120, store, options)).rejects.toMatchObject({
		name: 'CompositionAudioRenderLimitError', reason, renderedSections: repeats, totalDurationMs: repeats * 2000
	})
	expect(fetch).not.toHaveBeenCalled()
})

it('calcula la duración con la pista más larga aunque todas estén silenciadas', async () => {
	const track = { ...section.instruments[0], vol: 0 }
	const longer = { ...track, id: 'b', lines: 2, noteLines: [...track.noteLines, ...track.noteLines] }
	const store = { instruments: [{ possibleNotes: [{}, { src: '/muted.mp3' }] }] }
	const score = await prepareScore([block(2)], [{ ...section, instruments: [longer, track] }], 120, store)
	expect(score).toMatchObject({ duration: 8000, pickup: 0, events: [] })
	expect(score.samples.size).toBe(0)
})

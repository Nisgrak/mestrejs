import { createPinia, setActivePinia } from 'pinia'
import { expect, it } from 'vitest'
import { useSongStore, type Section } from '@/stores/songStore'
import { compileStrokes } from '@/utils/scoreMix'

it('mantiene los códigos de timba y programa talón y dedos por separado en un pulso', () => {
	setActivePinia(createPinia())
	const { instruments } = useSongStore()
	expect(instruments[5].possibleNotes.map(note => note.printSymbol)).toEqual(['', 'B', 'S', 'O', 'H▼', 'F▲'])
	const section: Section = {
		id: 'a', name: 'Manoteo', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 1 },
		instruments: [{ id: 't', type: 5, alias: 'Timba', vol: 1, lines: 1, noteLines: [[[[4, 5], 0, 4, 5]]] }]
	}
	const events = compileStrokes(section, {
		bpm: 120, delay: 25, volume: .4,
		sounds: instruments.map(instrument => instrument.possibleNotes.map(note => note.src?.[0] ?? null))
	})
	expect(events.map(({ time, url }) => [time, url])).toEqual([
		[0, '/sounds/timba/heel.mp3'], [62.5, '/sounds/timba/fingers.mp3'],
		[250, '/sounds/timba/heel.mp3'], [375, '/sounds/timba/fingers.mp3']
	])
})

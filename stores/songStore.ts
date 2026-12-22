import type { Sticking } from "@/utils/sticking"
import { defineStore, skipHydrate } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { buildArrangementFromLibrary, buildLegacySongFromComposition } from '@/utils/composition'

const DEFAULT_NOTE_SPACING = 10
const GUEST_SPACING_KEY = 'mestrejs:guest:noteSpacing'

function validSpacing(value: unknown) {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 30
		? value : DEFAULT_NOTE_SPACING
}

function readGuestSpacing() {
	try {
		const stored = localStorage.getItem(GUEST_SPACING_KEY)
		return stored ? validSpacing(Number(stored)) : DEFAULT_NOTE_SPACING
	} catch {
		return DEFAULT_NOTE_SPACING
	}
}

type DirectusUser = Record<string, any>

const TEAL = '#0f766e'
const VIOLET = '#7c3aed'
const ROSE = '#e11d48'
const AMBER = '#b45309'

export interface PossibleInstrumentNote {
	icon: string
	contact?: 'heel' | 'fingers'
	printSymbol: string
	manoteo?: string
	// Reading colour for strokes other than the instrument's main one, which stays in ink.
	color?: string
	src?: string[]
	files?: unknown[]
}

interface InstrumentDefinition {
	name: string
	possibleNotes: PossibleInstrumentNote[]
}

export const useSongStore = defineStore('song', () => {
	const bpm = ref(90)
	const name = ref('Partitura sin nombre')

	const beats: readonly Beat[] = [
		{
			name: '4/4',
			beatsPerBar: 4,
			numOfGroups: 4
		},
		{
			name: '6/8',
			beatsPerBar: 6,
			numOfGroups: 2
		},

	] as const

	const repeat = ref(true)
	const showNote = ref(false)
	// What reading colours: each hand, each kind of stroke, or nothing.
	const colorBy = useLocalStorage<'none' | 'hands' | 'hits'>('mestrejs:colorBy', 'hands')
	// Off: bars where an instrument repeats one of its own are not written again (utils/linkedBars).
	const showCopies = useLocalStorage('mestrejs:showCopies', false)
	const printCopies = useLocalStorage('mestrejs:printCopies', false)
	const horizontalView = ref(false)

	const sections = ref<Section[]>([])
	const sectionLibrary = ref<Section[]>([])
	const arrangement = ref<ArrangementItem[]>([])
	const hasCompositionModel = computed(() => sectionLibrary.value.length > 0 || arrangement.value.length > 0)

	const resolvedSections = computed(() => {
		if (!hasCompositionModel.value) {
			return sections.value
		}

		return buildLegacySongFromComposition(sectionLibrary.value, arrangement.value)
	})

	const user = ref<DirectusUser | undefined>(undefined)

	const flamVolume = ref(40)
	const flamDelay = ref(25)
	const noteSpacing = ref(DEFAULT_NOTE_SPACING)

	function initFlamSettings() {
		for (const [key, setting, max] of [
			['mestrejs:flamVolume', flamVolume, 100],
			['mestrejs:flamDelay', flamDelay, 60]
		] as const) {
			try {
				const value = Number(localStorage.getItem(key))
				if (Number.isInteger(value) && value >= 5 && value <= max) setting.value = value
			} catch { /* El navegador puede bloquear el almacenamiento. */ }
			watch(setting, value => {
				try { localStorage.setItem(key, String(value)) } catch { /* Solo durante esta sesión. */ }
			})
		}
	}

	function initNoteSpacing() {
		return watch(() => user.value?.id, (userId, _, onCleanup) => {
			noteSpacing.value = userId ? DEFAULT_NOTE_SPACING : readGuestSpacing()
			let ignoreLoad = false
			let loading = false
			let timer: ReturnType<typeof setTimeout> | undefined

			if (userId) {
				void $fetch<{ settings: Record<string, unknown> }>('/api/user/settings')
					.then(({ settings }) => {
						if (ignoreLoad) return
						loading = true
						noteSpacing.value = validSpacing(settings.noteSpacing)
						loading = false
					})
					.catch(() => { /* Conserva el valor actual si falla la carga. */ })
			}

			const stop = watch(noteSpacing, value => {
				if (loading) return
				if (!userId) {
					try {
						localStorage.setItem(GUEST_SPACING_KEY, String(value))
					} catch {
						// Sin almacenamiento disponible, el ajuste dura hasta recargar.
					}
					return
				}
				ignoreLoad = true
				clearTimeout(timer)
				timer = setTimeout(() => {
					void $fetch('/api/user/settings', {
						method: 'PATCH', body: { settings: { noteSpacing: value } }
					}).catch(() => { /* Mantén el ajuste en pantalla sin conexión. */ })
				}, 800)
			}, { flush: 'sync' })

			onCleanup(() => {
				stop()
				ignoreLoad = true
				clearTimeout(timer)
			})
		}, { immediate: true, flush: 'sync' })
	}

	const instruments: InstrumentDefinition[] = [
		{
			name: 'Alfaia',
			possibleNotes: [
				{
					icon: '',
					printSymbol: '',
					files: []
				},
				{
					icon: 'i-lucide-x',
					printSymbol: 'X',
					src: ['/sounds/alfaia/upperNote.mp3', '/sounds/alfaia/upperNote.wav']
				},
				{
					icon: 'i-lucide-minus',
					printSymbol: '—',
					color: TEAL,
					src: ['/sounds/alfaia/lowerNote.mp3', '/sounds/alfaia/lowerNote.wav']
				}
			]
		},
		{
			name: 'Caixa',
			possibleNotes: [
				{
					icon: '',
					printSymbol: '',
					files: []
				},
				{
					icon: 'i-lucide-x',
					printSymbol: 'X',
					src: ['/sounds/caixa/upperNote.mp3', '/sounds/caixa/upperNote.wav']
				},
				{
					icon: 'i-lucide-minus',
					printSymbol: '—',
					color: TEAL,
					src: ['/sounds/caixa/lowerNote.mp3', '/sounds/caixa/lowerNote.wav']
				}
			]
		},
		{
			name: 'Gonge',
			possibleNotes: [
				{
					icon: '',
					printSymbol: '',
					files: []
				},
				{
					icon: 'i-lucide-x',
					printSymbol: 'X',
					src: ['/sounds/gonge/upperNote.mp3', '/sounds/gonge/upperNote.wav']
				},
				{
					icon: 'i-lucide-minus',
					printSymbol: '—',
					color: TEAL,
					src: ['/sounds/gonge/lowerNote.mp3', '/sounds/gonge/lowerNote.wav']
				}
			]
		},
		{
			name: 'Repique',
			possibleNotes: [
				{
					icon: '',
					printSymbol: '',
					files: []
				},
				{
					icon: 'i-lucide-x',
					printSymbol: 'X',
					src: ['/sounds/repique/repinique.mp3']
				},
				{
					icon: 'i-lucide-minus',
					printSymbol: '—',
					color: TEAL,
					src: ['/sounds/repique/lowerNote.mp3', '/sounds/repique/lowerNote.wav']
				},
				{
					icon: 'i-lucide-circle',
					printSymbol: 'O',
					color: VIOLET,
					src: ['/sounds/repique/mediumNote.mp3', '/sounds/repique/mediumNote.wav']
				}
			]
		},
		{
			name: 'Surdo',
			possibleNotes: [
				{
					icon: '',
					printSymbol: '',
					files: []
				},
				{
					icon: 'i-lucide-x',
					printSymbol: 'X',
					src: ['/sounds/surdo/surdo_grave.mp3']
				},
				{
					icon: 'i-lucide-circle',
					printSymbol: 'O',
					color: VIOLET,
					src: ['/sounds/surdo/medio.mp3']
				},
				{
					icon: 'i-lucide-minus',
					printSymbol: '—',
					color: TEAL,
					src: ['/sounds/surdo/surdo_agudo.mp3']
				}
			]
		},
		{
			name: 'Timba',
			possibleNotes: [
				{
					icon: '',
					printSymbol: '',
					files: []
				},
				{
					icon: 'i-lucide-x',
					printSymbol: 'B',
					src: ['/sounds/timba/bass.mp3']
				},
				{
					icon: 'i-lucide-cookie',
					printSymbol: 'S',
					color: ROSE,
					src: ['/sounds/timba/slap.mp3']
				},
				{
					icon: 'i-lucide-minus',
					printSymbol: 'O',
					color: TEAL,
					src: ['/sounds/timba/open.mp3']
				},
				{
					icon: '',
					contact: 'heel',
					printSymbol: 'H▼',
					manoteo: 'Talón de la mano',
					color: AMBER,
					src: ['/sounds/timba/heel.mp3']
				},
				{
					icon: '',
					contact: 'fingers',
					printSymbol: 'F▲',
					manoteo: 'Puntas de los dedos',
					color: VIOLET,
					src: ['/sounds/timba/fingers.mp3']
				}
			]
		}
	]

	function getPossibleNotes(index: number) {

		return instruments[index].possibleNotes;

	}


	function getNameIntrument(index: number) {

		return instruments[index].name;

	}


	function getIconNoteInstrument(index: number, indexNote: number) {

		return instruments[index].possibleNotes[indexNote].icon;

	}


	const playing = ref(false)

	function initializeCompositionFromLegacy() {
		if (sections.value.length === 0) {
			sectionLibrary.value = []
			arrangement.value = []
			return
		}

		sectionLibrary.value = JSON.parse(JSON.stringify(sections.value)) as Section[]
		arrangement.value = buildArrangementFromLibrary(sectionLibrary.value)
	}

	function applyComposition(newSectionLibrary: Section[], newArrangement: ArrangementItem[]) {
		sectionLibrary.value = JSON.parse(JSON.stringify(newSectionLibrary)) as Section[]
		arrangement.value = JSON.parse(JSON.stringify(newArrangement)) as ArrangementItem[]
		sections.value = buildLegacySongFromComposition(sectionLibrary.value, arrangement.value)
	}

	function syncLegacySectionsFromComposition() {
		if (!hasCompositionModel.value) {
			return
		}

		sections.value = buildLegacySongFromComposition(sectionLibrary.value, arrangement.value)
	}


	return {
		bpm, sections, instruments, getPossibleNotes,
		getNameIntrument,
		getIconNoteInstrument,
		repeat,
		playing,
		user,
		name,
		showNote,
		// Kept in this browser: the server's defaults must not overwrite them on load.
		colorBy: skipHydrate(colorBy),
		showCopies: skipHydrate(showCopies),
		printCopies: skipHydrate(printCopies),
		horizontalView,
		flamVolume,
		flamDelay,
		noteSpacing,
		initFlamSettings,
		initNoteSpacing,
		beats,
		sectionLibrary,
		arrangement,
		resolvedSections,
		initializeCompositionFromLegacy,
		applyComposition,
		syncLegacySectionsFromComposition
	}
})

if (import.meta.hot) {
	import.meta.hot.accept(acceptHMRUpdate(useSongStore, import.meta.hot))
}

export interface Section {
	id: string;
	name: string;
	instruments: Instrument[];
	beat: Beat;
	// Pulses left out at the start of the first bar and at the end of the last bar.
	cut?: { start?: number, end?: number };
	// Optional label per row (e.g. "2/4"); a row's pulses come from its groups in noteLines.
	rowBeatNames?: (string | null)[];
	// Bars written once that sound several times (rows from–to, both included).
	rowRepeats?: RowRepeat[];
}

export interface RowRepeat {
	from: number;
	to: number;
	times: number;
}

export interface Beat {
	name: string;
	beatsPerBar: number;
	numOfGroups: number;
}

export interface ArrangementItem {
	id: string
	sectionId: string
	repeats: number
}

export interface Page {
	id: string
	name: string
	password: string
	partitures: Partiture[]
}

export interface Instrument {
	id: string
	type: number;
	alias: string;
	lines: number;
	vol: number;
	noteLines: Note[][][]
	sticking?: Record<string, Sticking>
	// Bars written as copies of an earlier bar of this instrument: { copy row: original row }.
	links?: Record<string, number>
}

export type Note = number[] | number;

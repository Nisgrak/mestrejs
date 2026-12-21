<template>
	<div
		v-if="section"
		class="section flex w-full flex-col min-w-0 bg-white p-2 md:p-4"
		:class="{ 'one-voice': oneVoice, 'is-reading': reading, 'is-horizontal': horizontalView, 'is-mobile': mobile, 'is-compact': reading || overview }"
	>
		<div class="section-controls flex items-center gap-1.5">
			<h2 v-if="reading" class="min-w-0 flex-1 text-lg font-bold [overflow-wrap:anywhere]">{{ section.name || 'Sin nombre' }} <small class="font-normal text-slate-600">{{ section.beat.name }}</small></h2>
			<UInput v-else
				class="min-w-0 flex-1 font-medium"
				:ui="{ base: 'min-w-0 truncate' }"
				:model-value="section.name"
				@update:model-value="emit('update:section', Object.assign(section, { name: $event }))"
				aria-label="Nombre de la sección"
			/>

			<div
				class="section-actions flex h-10 shrink-0 items-center gap-0 overflow-hidden rounded-md border border-slate-200 md:h-9"
			>
				<UTooltip :text="playing ? 'Parar sección' : 'Reproducir sección'">
					<UButton
						class="h-full rounded-none rounded-l-md"
						color="primary"
						:disabled="!playing && (!section.instruments.length || songStore.playing)"
						:icon="playing ? 'i-lucide-square' : 'i-lucide-play'"
						@click="playing ? pause() : play()"
						:aria-label="playing ? 'Parar sección' : 'Reproducir sección'"
					/>
				</UTooltip>
				<UTooltip v-if="!reading && section.instruments.length" text="Añadir instrumento">
					<UButton
						class="h-8 px-2 md:h-9"
						icon="i-lucide-plus"
						variant="ghost"
						@click="addInstrument"
						aria-label="Añadir instrumento"
					/>
				</UTooltip>
				<UDropdownMenu v-if="!reading" :items="beatMenuItems">
					<UButton
						class="h-8 px-2 md:h-9"
						variant="ghost"
						:aria-label="`Compás ${section.beat.name}${cut.start || cut.end ? ', recortado' : ''}`"
						:trailing-icon="cut.start || cut.end ? 'i-lucide-scissors' : undefined"
					>
						{{ section.beat.name }}
					</UButton>
				</UDropdownMenu>
			</div>
			<ScoreLayer v-if="!reading && section.instruments.length && (!mobile || horizontalView)" v-model="editing" />
			<UButton v-if="mobile && section.instruments.length" class="mode-action" variant="soft"
				:icon="reading ? 'i-lucide-pencil' : 'i-lucide-book-open'"
				@click="() => { reading = !reading }">{{ reading ? 'Editar' : 'Leer' }}</UButton>
			<UButton v-if="!mobile && section.instruments.length" icon="i-lucide-sliders-vertical"
				:aria-expanded="mixerOpen" :variant="mixerOpen || soloAudio ? 'soft' : 'outline'"
				@click="() => { mixerOpen = !mixerOpen }">Mezcla<span v-if="soloAudio"> · S</span></UButton>
		</div>
		<UButton v-if="!section.instruments.length" block variant="soft" icon="i-lucide-plus" @click="reading = false; addInstrument()">Añadir instrumento</UButton>
		<template v-else>
			<div class="score-options">
				<ScoreLayer v-if="mobile && !reading && !horizontalView" v-model="editing" />
				<strong v-if="oneVoice && reading" class="voice-title">{{ active.alias || songStore.instruments[active.type].name }}</strong>
				<USelect v-else-if="reading" aria-label="Qué mostrar" class="voice-filter" :items="voiceOptions"
					:model-value="solo ? active.id : 'all'" @update:model-value="filterVoice" />
				<div v-else-if="mobile && !horizontalView" class="view-options">
					<button v-for="n in zoomChoices" :key="n" :aria-label="zoomLabel(n)" :aria-pressed="zoom === n" @click="zoom = n">
						{{ n * section.beat.beatsPerBar }}
					</button>
				</div>
				<USelect v-if="mobile && active && !oneVoice" class="listen-select" :class="{ 'compact-listen': !horizontalView && !reading }" aria-label="Qué escuchar"
					:items="listenOptions" :model-value="listening" @update:model-value="setListening">
					<template v-if="!horizontalView && !reading" #default>
						<UIcon :name="listening === 'minus' ? 'i-lucide-volume-x' : listening === 'solo' ? 'i-lucide-headphones' : 'i-lucide-volume-2'"
							:class="listening === 'all' ? '' : 'text-primary'" class="size-5" />
					</template>
				</USelect>
			</div>
			<ul v-if="legend.length" class="color-legend" aria-label="Leyenda de colores">
				<li v-for="item in legend" :key="item.key" :title="item.title" :data-tone="item.tone" :style="item.color ? { color: item.color } : undefined">
					<b v-if="item.tone">{{ item.key }}</b>
					<ManoteoIcon v-else-if="item.symbol?.contact" :contact="item.symbol.contact" class="size-5" />
					<UIcon v-else-if="item.symbol?.icon" :name="item.symbol.icon" class="size-4" />
					<span>{{ item.label }}<span v-if="item.title" class="sr-only">: {{ item.title }}</span></span>
				</li>
			</ul>
			<div class="studio" :class="{ 'with-mixer': !mobile && mixerOpen }">
				<div ref="toolbar" v-show="!reading" class="writing-dock"></div>
				<div class="ensemble">
					<div class="score-line" :class="{ single: solo }" :style="{ gridTemplateColumns: gridColumns, columnGap: mobile && !horizontalView ? undefined : songStore.noteSpacing + 'px' }">
						<InstrumentRow
							v-for="(instrument, index) in section.instruments"
							:key="instrument.id" :ref="instrumentsRefs.set"
							v-show="!solo || instrument === active"
							v-model:mode="mode"
							v-model:editing="editing"
							:instrument="instrument" :beat="section.beat" :cut="cut" :layout="layout" :color-by="colorBy" :reading="reading"
							:toolbar="toolbar" :horizontal-view="horizontalView" :overview="overview"
							:one-voice="oneVoice" :active="instrument === active" :marked="!oneVoice && instrument === active && (!reading || view !== 0)"
							:show-hands="editing || showHands"
							:columns="columns" :track="solo ? 0 : index" :tracks="solo ? 1 : section.instruments.length"
							@activate="activate(instrument.id)"
							@update:instrument="update(index,$event)"
							@duplicate="duplicateInstrument(index)"
							@move="moveInstrument(index, $event)"
							@remove="emit('update:section', {...section, instruments: section.instruments.filter((_,i)=>i!==index)})"
							@resize-row="resizeRow"
						/>
					</div>
				</div>
				<SectionMixer v-if="!mobile" v-show="mixerOpen" :instruments="section.instruments" v-model:solo="soloAudio" @change="update" />
			</div>
		</template>

		<UModal
			v-model:open="showConfirmBeatModal"
			title="Cambio de compás"
			description="Cambiar el compás reiniciará las notas de la sección."
		>
			<template #body>
				<div class="grid gap-3">
					<p>¿Quieres cambiar el compás?</p>
					<div class="flex justify-end gap-2">
						<UButton
							color="neutral"
							variant="ghost"
							@click="cancelBeatChange"
						>Cancelar</UButton>
						<UButton
							color="primary"
							@click="confirmBeatChange"
						>Cambiar</UButton>
					</div>
				</div>
			</template>
		</UModal>

		<UModal
			v-model:open="showSelectInstrumentModal"
			title="Selecciona un instrumento"
			description="Elige el instrumento que quieres añadir a la sección."
		>
			<template #body>
				<div class="grid gap-3">
					<div class="grid grid-cols-2 gap-2 md:grid-cols-3">
						<UButton
							v-for="(instrument, index) in songStore.instruments"
							:key="instrument.name"
							color="neutral"
							variant="outline"
							class="min-h-11 justify-center"
							@click="confirmAddInstrument(index)"
						>
							{{ instrument.name }}
						</UButton>
					</div>
					<div class="flex justify-end gap-2">
						<UButton
							color="neutral"
							variant="ghost"
							@click="() => { showSelectInstrumentModal = false }"
						>Cancelar</UButton>
					</div>
				</div>
			</template>
		</UModal>
	</div>
</template>

<script lang="ts" setup>
import { type Beat, type Section, type Instrument, type PossibleInstrumentNote } from '../stores/songStore';
import InstrumentRow from './InstrumentRow.vue';
import { computed, nextTick, onBeforeUnmount, type PropType, ref, watch } from 'vue';
import { useTemplateRefsList } from '@vueuse/core'
import { generateNewLine } from '../utils/lines'

import { createId } from '@/utils/id';
import { prepareScore } from '@/utils/compositionAudio';
import { getPlayedDurationMs, getRowMeter, getSectionCut, getSectionWindow } from '@/utils/sectionCut';
import { pruneSticking } from '@/utils/sticking';
import {
	configurePlaybackAudioSession,
	getAudioContextDiagnostics,
	startAudioContext,
	watchAudioReturn
} from '@/utils/browserAudio';
import { mixerLevels, startScorePlayback } from '@/utils/scorePlayback'
import { emitAudioDebug } from '@/utils/audioDebug';

const props = defineProps({
	section: {
		type: Object as PropType<Section>,
		required: true,
	},
	horizontalView: {
		type: Boolean,
		required: true,
	},
	mobile: Boolean,
	showHands: Boolean
})

const emit = defineEmits(['update:section'])
const reading = defineModel<boolean>('reading', { default: false })
let songStore = useSongStore()
let playing = ref(false)
const instrumentsRefs = useTemplateRefsList<InstanceType<typeof InstrumentRow>>()
const toast = useToast()
const showConfirmBeatModal = ref(false)
const showSelectInstrumentModal = ref(false)
const pendingBeat = ref<Beat | null>(null)
const toolbar = ref<HTMLElement>()
const mixerOpen = defineModel<boolean>('mixerOpen', { default: false })
const view = ref(0)
const selectedId = ref('')
const active = computed(() => props.section.instruments.find(t => t.id === selectedId.value) ?? props.section.instruments[0])
const oneVoice = computed(() => props.section.instruments.length === 1)
watch(oneVoice, single => {
	if (single) {
		view.value = 0
		setListening('all')
	}
})
const solo = computed(() => !oneVoice.value && reading.value && view.value === 2)
// Stroke colours only make sense for one instrument; with several, each row would be its own rainbow.
const colorBy = computed(() => !reading.value ? 'none'
	: songStore.colorBy === 'hits' && !oneVoice.value && !solo.value ? 'hands' : songStore.colorBy)
type LegendItem = { key: string, label: string, title?: string, tone?: 'D' | 'I', color?: string, symbol?: PossibleInstrumentNote }
const legend = computed((): LegendItem[] => {
	if (colorBy.value === 'hands') {
		return props.section.instruments.some(track => (!solo.value || track === active.value) && track.sticking)
			? [{ key: 'D', label: 'Derecha', tone: 'D' }, { key: 'I', label: 'Izquierda', tone: 'I' }] : []
	}
	if (colorBy.value !== 'hits' || !active.value) return []
	const notes = songStore.instruments[active.value.type].possibleNotes
	const used = new Set(active.value.noteLines.flat(3))
	return notes.flatMap((note, index) => index && used.has(index)
		? [{ key: String(index), label: note.printSymbol, title: note.manoteo, symbol: note, color: note.color }] : [])
})
const soloAudio = defineModel<string>('soloAudio', { default: '' })
const excludedAudio = defineModel<string>('excludedAudio', { default: '' })
watch(() => props.mobile, mobile => {
	if (mobile && (soloAudio.value || excludedAudio.value)) selectedId.value = soloAudio.value || excludedAudio.value
}, { immediate: true })
const listening = computed(() => soloAudio.value ? 'solo' : excludedAudio.value ? 'minus' : 'all')
function setListening(value: string) {
	const id = active.value?.id ?? ''
	soloAudio.value = value === 'solo' ? id : ''
	excludedAudio.value = value === 'minus' ? id : ''
}
watch(() => active.value?.id, () => {
	if (props.mobile) setListening(listening.value)
})
const levels = computed(() => mixerLevels([props.section], { [props.section.id]: soloAudio.value }, { [props.section.id]: excludedAudio.value }))
watch(levels, next => sectionPlaybackSource?.setLevels(next))
const editing = ref(false)
watch(reading, () => { editing.value = false })
const mode = ref<'cycle' | 'paint'>('cycle')
const zoom = ref(props.section.beat.numOfGroups === 2 ? 1 : 2)
// The widest bar sets the line, so 2/4 and 4/4 bars keep their pulses aligned and a 5/4 bar is not split.
const lineWidth = computed(() => Math.max(props.section.beat.numOfGroups, ...cut.value.rowPulses))
function zoomLabel(n: number) {
	return n * props.section.beat.beatsPerBar + (n === lineWidth.value ? ' · Vista' : n === 1 ? ' · Zoom' : ' · Mitad')
}
const zoomChoices = computed(() => lineWidth.value === 2 ? [2,1] : [...new Set([lineWidth.value,2,1])])
const overview = computed(() => !reading.value && !editing.value && props.mobile && !props.horizontalView && zoom.value === lineWidth.value)
const columns = computed(() => reading.value || !props.mobile || props.horizontalView ? lineWidth.value : zoom.value)
// Where each bar starts: its first grid line (stacked view) and its first column (horizontal view),
// plus the time signature to print on bars that change it.
const layout = computed(() => {
	const { rowPulses } = cut.value
	const lines: number[] = []
	const starts: number[] = []
	let line = 0
	let start = 0
	for (const pulses of rowPulses) {
		lines.push(line)
		starts.push(start)
		line += Math.ceil(pulses / columns.value)
		start += pulses
	}
	const names = rowPulses.map((pulses, row) => getRowMeter(props.section, pulses, row))
	const meters = names.map((name, row) => name !== (row ? names[row - 1] : props.section.beat.name) ? name : undefined)
	return { lines, starts, meters, total: start }
})
const gridColumns = computed(() => {
	const count = props.horizontalView ? Math.max(1, layout.value.total) : columns.value
	const width = props.horizontalView ? props.section.beat.beatsPerBar * 46 + 'px' : 'minmax(0,1fr)'
	return (oneVoice.value ? '' : props.horizontalView ? '98px' : props.mobile ? 'min(20%, 86px)' : '100px') + ' repeat(' + count + ',' + width + ')'
})
const voiceOptions = computed(() => [
	{ value: 'all', label: 'Ver todos' },
	...props.section.instruments.map(item => ({ value: item.id, label: 'Ver solo ' + item.alias }))
])
const listenOptions = computed(() => [
	{ value: 'all', label: 'Oír todo' },
	{ value: 'solo', label: 'Solo ' + active.value?.alias },
	{ value: 'minus', label: 'Sin ' + active.value?.alias }
])
function filterVoice(id: string) {
	if (id !== 'all') selectedId.value = id
	view.value = id === 'all' ? 0 : 2
}
function pick(id: string) {
	selectedId.value = id
	if (reading.value && !view.value) view.value = 1
}
function activate(id: string) {
	if (oneVoice.value) return
	if (reading.value && view.value === 1 && active.value?.id === id) { view.value = 0; return }
	pick(id)
}
function update(index: number, instrument: Instrument) {
	const instruments = props.section.instruments.slice()
	instruments[index] = instrument
	emit('update:section', {...props.section, instruments})
}
watch(() => props.section.beat.name, () => {zoom.value = props.section.beat.numOfGroups === 2 ? 1 : 2})
watch(() => props.section.instruments, items => {
	if (!items.some(t => t.id === excludedAudio.value)) excludedAudio.value = ''
	if (!items.some(t => t.id === soloAudio.value)) soloAudio.value = ''
})
type SectionPlaybackEvent = {
	startMs: number
	endMs: number
	noteIndex: number
	subNote?: number
}
const activePlaybackKeys = new Map<number, string>()
let sectionAudioContext: AudioContext | null = null
let sectionPlaybackSource: ReturnType<typeof startScorePlayback> | null = null
let sectionPlaybackStartedAtSec = 0
let sectionPlaybackDurationMs = 0
let sectionPlaybackAnimationFrame = 0
let sectionPlaybackRunId = 0
let sectionDebugFrameCount = 0
const cut = computed(() => getSectionCut(props.section))
const beatMenuItems = computed(() => {
	const { start, end, rowPulses, total } = cut.value
	const first = rowPulses[0] ?? props.section.beat.numOfGroups
	const last = rowPulses.at(-1) ?? props.section.beat.numOfGroups
	const fits = (from: number, to: number) => from + to < total
	const pulse = (label: string, checked: boolean, disabled: boolean, onSelect: () => void) =>
		({ label, type: 'checkbox' as const, checked, disabled, onSelect })
	return [
		songStore.beats.map((beat) => ({
			label: beat.name,
			disabled: beat.name === props.section.beat.name,
			onSelect: () => changeBeat(beat)
		})),
		[{
			label: `Empieza en el pulso ${start + 1}`, icon: 'i-lucide-arrow-right-to-line',
			children: Array.from({ length: first }, (_, p) =>
				pulse(`Pulso ${p + 1}`, p === start, !fits(p, end), () => setCut(p, end)))
		}, {
			label: `Termina en el pulso ${last - end}`, icon: 'i-lucide-arrow-left-to-line',
			children: Array.from({ length: last }, (_, p) =>
				pulse(`Pulso ${p + 1}`, last - 1 - p === end, !fits(start, last - 1 - p), () => setCut(start, last - 1 - p)))
		}]
	]
})

// A bar's pulses are its groups: resize that bar in every instrument so they stay aligned.
function resizeRow(row: number, pulses: number) {
	const { beatsPerBar } = props.section.beat
	const instruments = props.section.instruments.map(instrument => {
		const line = instrument.noteLines[row]
		if (!line || line.length === pulses) return instrument
		const noteLines = instrument.noteLines.slice()
		noteLines[row] = line.length > pulses ? line.slice(0, pulses)
			: [...line, ...generateNewLine(pulses - line.length, beatsPerBar)]
		return pruneSticking({ ...instrument, noteLines })
	})
	const { rowBeatNames, ...section } = props.section
	const names = rowBeatNames?.slice()
	if (names?.[row]) names[row] = null
	emit('update:section', names?.some(Boolean) ? { ...section, instruments, rowBeatNames: names } : { ...section, instruments })
}

function setCut(start: number, end: number) {
	const { cut: _, ...section } = props.section
	emit('update:section', start || end ? { ...section, cut: { start, end } } : section)
}

let getPlayingLength = () => getPlayedDurationMs(props.section, songStore.bpm)
let getTimeOfNote = (groups = props.section.beat.beatsPerBar) => {
	return 60000 / songStore.bpm / groups;
}

let changeBeat = async (newBeat: Beat) => {
	if (newBeat.name === props.section.beat.name) {
		return
	}

	pendingBeat.value = newBeat
	showConfirmBeatModal.value = true
}

const playbackEventsByInstrument = computed<SectionPlaybackEvent[][]>(() => {
	return props.section.instruments.map((instrument) => {
		const events: SectionPlaybackEvent[] = []
		let accTime = 0
		let noteInInstrument = 0

		for (const noteLine of instrument.noteLines) {
			for (const group of noteLine) {
				const timeOfGroup = getTimeOfNote(group.length)

				for (const note of group) {
					if (Array.isArray(note)) {
						const noteLong = timeOfGroup / note.length

						for (let indexSubNote = 0; indexSubNote < note.length; indexSubNote++) {
							events.push({
								startMs: accTime,
								endMs: accTime + noteLong,
								noteIndex: noteInInstrument,
								subNote: indexSubNote
							})
							accTime += noteLong
						}
					} else {
						events.push({
							startMs: accTime,
							endMs: accTime + timeOfGroup,
							noteIndex: noteInInstrument
						})
						accTime += timeOfGroup
					}

					noteInInstrument++
				}
			}
		}

		return events
	})
})

function findPlaybackEvent(events: SectionPlaybackEvent[], offsetMs: number) {
	if (events.length === 0 || offsetMs < 0) {
		return null
	}

	let low = 0
	let high = events.length - 1
	let candidate: SectionPlaybackEvent | null = null

	while (low <= high) {
		const middle = Math.floor((low + high) / 2)
		const event = events[middle]

		if (event.startMs <= offsetMs) {
			candidate = event
			low = middle + 1
		} else {
			high = middle - 1
		}
	}

	return candidate && candidate.endMs > offsetMs ? candidate : null
}

function getPlaybackKey(event: SectionPlaybackEvent) {
	return `${event.noteIndex}:${event.subNote ?? 'main'}`
}

function clearInstrumentPlaybackHighlight(instrumentIndex: number) {
	const previousKey = activePlaybackKeys.get(instrumentIndex)
	if (!previousKey) {
		return
	}

	const [noteIndex] = previousKey.split(':')
	const instrumentRow = instrumentsRefs.value[instrumentIndex]
	instrumentRow?.notesRefs[Number(noteIndex)]?.setPlayingState(null)
	activePlaybackKeys.delete(instrumentIndex)
}

function setInstrumentPlaybackEvent(instrumentIndex: number, event: SectionPlaybackEvent | null) {
	const nextKey = event ? getPlaybackKey(event) : ''
	const previousKey = activePlaybackKeys.get(instrumentIndex) || ''

	if (previousKey === nextKey) {
		return false
	}

	clearInstrumentPlaybackHighlight(instrumentIndex)

	if (event) {
		const instrumentRow = instrumentsRefs.value[instrumentIndex]
		instrumentRow?.notesRefs[event.noteIndex]?.setPlayingState(event.subNote ?? true)
		activePlaybackKeys.set(instrumentIndex, nextKey)
	}

	return true
}

function syncPlaybackTime(offsetMs: number) {
	const eventsByInstrument = playbackEventsByInstrument.value
	const activeIndex = props.section.instruments.indexOf(active.value)
	const followActive = solo.value || ((props.horizontalView || (reading.value && view.value === 1)) && !!findPlaybackEvent(eventsByInstrument[activeIndex] || [], offsetMs))
	let following = false

	for (let indexInstrument = 0; indexInstrument < eventsByInstrument.length; indexInstrument++) {
		const event = findPlaybackEvent(eventsByInstrument[indexInstrument], offsetMs)
		const changed = setInstrumentPlaybackEvent(indexInstrument, event)
		const instrumentRow = instrumentsRefs.value[indexInstrument]

		// Follow one track at a time, handing off when a shorter instrument ends.
		if (!following && event && instrumentRow && (!followActive || props.section.instruments[indexInstrument] === active.value)) {
			following = true
			if (changed) instrumentRow.scrollToNote(event.noteIndex)
		}
	}
}

function clearPlaybackHighlights() {
	for (const instrumentIndex of Array.from(activePlaybackKeys.keys())) {
		clearInstrumentPlaybackHighlight(instrumentIndex)
	}

	activePlaybackKeys.clear()
}


function stopSectionPlaybackSource() {
	sectionPlaybackSource?.stop()
	sectionPlaybackSource = null
}

function cancelSectionPlaybackAnimationFrame() {
	if (!sectionPlaybackAnimationFrame || typeof window === 'undefined') {
		return
	}

	cancelAnimationFrame(sectionPlaybackAnimationFrame)
	sectionPlaybackAnimationFrame = 0
}

function finishSectionPlayback() {
	cancelSectionPlaybackAnimationFrame()
	stopSectionPlaybackSource()
	playing.value = false
	songStore.playing = false
	clearPlaybackHighlights()
}

function runSectionPlaybackFrame(runId: number) {
	if (!playing.value || runId !== sectionPlaybackRunId || sectionPlaybackDurationMs <= 0) {
		return
	}

	const elapsedMs = sectionPlaybackSource?.elapsedMs ?? 0

	const playheadMs = elapsedMs % sectionPlaybackDurationMs + getSectionWindow(props.section, songStore.bpm).fromMs
	if (sectionDebugFrameCount < 5) {
		sectionDebugFrameCount++
		emitAudioDebug('section', 'playback frame', {
			sectionId: props.section.id,
			frame: sectionDebugFrameCount,
			elapsedMs: Math.round(elapsedMs),
			playheadMs: Math.round(playheadMs),
			audioContextTime: sectionAudioContext?.currentTime
		})
	}
	syncPlaybackTime(playheadMs)
	sectionPlaybackAnimationFrame = requestAnimationFrame(() => runSectionPlaybackFrame(runId))
}

async function startSectionPlaybackWithWebAudio(runId: number) {
	emitAudioDebug('section', 'web audio playback start', { sectionId: props.section.id })
	emitAudioDebug('section', 'audio session playback request', { sectionId: props.section.id, ...configurePlaybackAudioSession() })
	emitAudioDebug('section', 'web audio unlock begin', { sectionId: props.section.id })
	const { context: audioContext, unlock: unlockResult } = await startAudioContext()
	sectionAudioContext = audioContext
	audioContext.onstatechange = () => emitAudioDebug('section', 'web audio state changed', { sectionId: props.section.id, ...getAudioContextDiagnostics(audioContext) })
	emitAudioDebug('section', 'web audio unlock result', { sectionId: props.section.id, ...unlockResult })
	if (audioContext.state !== 'running') {
		throw new Error(`AudioContext did not start: ${audioContext.state}`)
	}
	const section = props.section
	const score = await prepareScore([{ id: section.id, sectionId: section.id, repeats: 1 }], [section], songStore.bpm, songStore, { live: true })

	if (runId !== sectionPlaybackRunId || !playing.value) {
		emitAudioDebug('section', 'web audio start aborted after buffer', { sectionId: props.section.id, runId, sectionPlaybackRunId, playing: playing.value })
		return
	}

	sectionPlaybackSource = startScorePlayback(audioContext, score, songStore.repeat, () => {
		if (runId === sectionPlaybackRunId) finishSectionPlayback()
	}, levels.value)
	sectionPlaybackStartedAtSec = sectionPlaybackSource.downbeat
	syncPlaybackTime(getSectionWindow(section, songStore.bpm).fromMs)
	emitAudioDebug('section', 'web audio source started', { sectionId: props.section.id, startAt: sectionPlaybackStartedAtSec, ...getAudioContextDiagnostics(audioContext) })
	sectionDebugFrameCount = 0
	sectionPlaybackAnimationFrame = requestAnimationFrame(() => runSectionPlaybackFrame(runId))
}

let play = async () => {
	emitAudioDebug('section', 'play clicked', {
		sectionId: props.section.id,
		alreadyPlaying: playing.value,
		instruments: props.section.instruments.length,
		userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined
	})

	if (playing.value) {
		emitAudioDebug('section', 'play ignored', { sectionId: props.section.id, playing: playing.value })
		return
	}

	pause()
	const runId = ++sectionPlaybackRunId

	playing.value = true
	songStore.playing = true
	sectionPlaybackDurationMs = getPlayingLength()
	emitAudioDebug('section', 'playback timeline created', { sectionId: props.section.id, durationMs: sectionPlaybackDurationMs })

	if (sectionPlaybackDurationMs <= 0) {
		emitAudioDebug('section', 'playback has no duration', { sectionId: props.section.id })
		finishSectionPlayback()
		return
	}

	try {
		await startSectionPlaybackWithWebAudio(runId)
	} catch (error) {
		console.error('Error playing section:', error)
		emitAudioDebug('section', 'playback error', { sectionId: props.section.id, message: error instanceof Error ? error.message : String(error) })

		if (runId === sectionPlaybackRunId) {
			finishSectionPlayback()
			toast.add({
				title: 'Error al reproducir la sección',
				description: error instanceof Error ? error.message : undefined,
				color: 'error'
			})
		}
	}
}

let pause = () => {
	sectionPlaybackRunId++
	playing.value = false
	songStore.playing = false
	cancelSectionPlaybackAnimationFrame()
	stopSectionPlaybackSource()
	clearPlaybackHighlights()
}

let addInstrument = () => {
	showSelectInstrumentModal.value = true
}

function confirmAddInstrument(index: number) {
	if (Number.isNaN(index) || index < 0 || index >= songStore.instruments.length) {
		toast.add({ title: 'Instrumento invalido', color: 'warning' })
		return
	}

	createInstrument(index)
	showSelectInstrumentModal.value = false
}

function cancelBeatChange() {
	showConfirmBeatModal.value = false
	pendingBeat.value = null
}

function confirmBeatChange() {
	if (!pendingBeat.value) {
		return
	}

	delete props.section.cut
	delete props.section.rowBeatNames
	emit('update:section', Object.assign(props.section, { beat: pendingBeat.value }))

	for (const instrument of props.section.instruments) {
		delete instrument.sticking
		instrument.noteLines = [generateNewLine(pendingBeat.value.numOfGroups, pendingBeat.value.beatsPerBar)]
	}

	showConfirmBeatModal.value = false
	pendingBeat.value = null
}

function moveInstrument(index: number, direction: number) {
	const instruments = [...props.section.instruments]
	const [item] = instruments.splice(index, 1)
	instruments.splice(index + direction, 0, item)
	pick(item.id)
	emit('update:section', { ...props.section, instruments })
}

function duplicateInstrument(indexInstrument: number) {
	const instrument = props.section.instruments[indexInstrument]
	if (!instrument) {
		return
	}

	const duplicate = {
		...instrument,
		id: createId(),
		noteLines: JSON.parse(JSON.stringify(instrument.noteLines))
	}

	emit('update:section', Object.assign(props.section, {
		instruments: [
			...props.section.instruments.slice(0, indexInstrument + 1),
			duplicate,
			...props.section.instruments.slice(indexInstrument + 1)
		]
	}))
}

let createInstrument = (indexInstrument: number) => {
	const id = createId()
	pick(id)

	emit('update:section', Object.assign(props.section, {
		instruments: [
			...props.section.instruments, {
				alias: songStore.instruments[indexInstrument].name,
				id,
				lines: 1,
				vol: 1,
				type: indexInstrument,
				noteLines: [generateNewLine(cut.value.rowPulses[0] ?? props.section.beat.numOfGroups, props.section.beat.beatsPerBar)]

			}
		]
	})
	)
}




watch(() => songStore.repeat, (repeat) => {
	if (sectionPlaybackSource) {
		sectionPlaybackSource.loop = repeat
	}
})

const stopWatchingAudioReturn = watchAudioReturn(() => sectionAudioContext, () => !!sectionPlaybackSource && playing.value, () => pause())

onBeforeUnmount(() => {
	stopWatchingAudioReturn()
	if (playing.value) pause()
	clearPlaybackHighlights()
})

defineExpose({
	getPlayingLength,
	play,
	pause,
	syncPlaybackTime,
	clearPlaybackHighlights,
	idSection: () => props.section.id
})
</script>

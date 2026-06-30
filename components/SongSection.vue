<template>
	<div
		v-if="section"
		class="section flex w-full flex-col rounded-lg border-1 p-3 md:p-5"
		:class="horizontalView ? 'md:w-max' : ''"
	>
		<div class="flex flex-wrap">
			<div
				ref="sectionControlsRef"
				class="mb-3 flex flex-wrap items-center gap-1.5 md:mb-5 md:gap-3"
				:style="sectionControlsStyle"
				:class="{
					'w-[320px] flex-nowrap overflow-x-auto bg-white py-2 lg:w-[600px]': horizontalView,
					'w-full flex-wrap': !horizontalView
				}"
			>
				<UInput
					class="font-medium"
					:class="horizontalView ? 'min-w-0 flex-1 text-base md:w-44 md:flex-none md:shrink-0' : 'w-full text-base md:w-72 md:text-xl'"
					:model-value="section.name"
					@update:model-value="emit('update:section', Object.assign(section, { name: $event }))"
					aria-label="Nombre de la sección"
				/>

				<div
					class="flex h-8 items-center gap-0 overflow-hidden rounded-md border border-slate-200 md:h-9 md:shrink-0"
					:class="horizontalView ? 'w-auto shrink-0' : 'w-full md:w-auto'"
				>
					<UTooltip :text="playing ? 'Pausar reproducción' : 'Reproducir sección'">
						<UButton
							class="h-full rounded-none rounded-l-md"
							color="primary"
							:disabled="section.instruments.length == 0"
							:icon="playing ? 'i-lucide-square' : 'i-lucide-play'"
							@click="playing ? pause() : play()"
							:aria-label="playing ? 'Pausar reproducción' : 'Reproducir sección'"
						/>
					</UTooltip>
					<UTooltip text="Añadir instrumento">
						<UButton
							class="h-8 px-2 md:h-9"
							icon="i-lucide-plus"
							variant="ghost"
							@click="addInstrument"
							aria-label="Añadir instrumento"
						/>
					</UTooltip>
					<UDropdownMenu :items="beatMenuItems">
						<UButton
							class="h-8 px-2 md:h-9"
							variant="ghost"
							:aria-label="`Compás ${section.beat.name}`"
						>
							{{ section.beat.name }}
						</UButton>
					</UDropdownMenu>
				</div>
			</div>
			<div class="flex-grow" />
		</div>

		<div ref="parentRef">
			<InstrumentRow
				v-for="(instrument, indexInstrument) in section.instruments"
				:ref="instrumentsRefs.set"
				:key="instrument.id"
				:instrument="section.instruments[indexInstrument]"
				:beat="section.beat"
				:horizontal-view="horizontalView"
				:sync-notes-scroll="syncNotesScroll"
				:class="[`beat-${section.beat.name}`, 'mb-2 last:mb-0']"
				@notes-scroll="syncInstrumentNotesScroll(indexInstrument, $event)"
				@update:instrument="emit('update:section', Object.assign(section, { instruments: section.instruments.map((instrument, index) => index === indexInstrument ? $event : instrument) }))"
				@duplicate="duplicateInstrument(indexInstrument)"
				@remove="emit('update:section', Object.assign(section, { instruments: section.instruments.filter((_, index) => index !== indexInstrument) }))"
			/>
		</div>

		<UModal
			v-model:open="showConfirmBeatModal"
			title="Cambio de compás"
			description="Cambiar el compás reiniciará las notas de la sección."
		>
			<template #body>
				<div class="grid gap-3">
					<p>¿Vas a perder todas las notas de esta sección, estás seguro?</p>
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
							@click="showSelectInstrumentModal = false"
						>Cancelar</UButton>
					</div>
				</div>
			</template>
		</UModal>
	</div>
</template>

<script lang="ts" setup>
import { type Beat, type Section } from '../stores/songStore';
import InstrumentRow from './InstrumentRow.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, type PropType, ref, watch } from 'vue';
import { useTemplateRefsList } from '@vueuse/core'
import { generateNewLine } from '../utils/lines'
import { dragAndDrop } from '@formkit/drag-and-drop/vue';
import { createId } from '@/utils/id';
import { buildCompositionAudio } from '@/utils/compositionAudio';
import {
	configurePlaybackAudioSession,
	getAudioContextDiagnostics,
	getSharedAudioContext,
	unlockAudioContext
} from '@/utils/browserAudio';
import { emitAudioDebug } from '@/utils/audioDebug';

let songStore = useSongStore()
let playing = ref(false)
const instrumentsRefs = useTemplateRefsList<InstanceType<typeof InstrumentRow>>()
const toast = useToast()
const showConfirmBeatModal = ref(false)
const showSelectInstrumentModal = ref(false)
const pendingBeat = ref<Beat | null>(null)
const sectionControlsOffset = ref(0)
const SECTION_LEFT_BLEED_PX = 12
const sectionControlsBaseScrollLeft = ref(0)
const sectionControlsPinThreshold = ref(0)
const sectionControlsStyle = computed(() => {
	if (!props.horizontalView) {
		return undefined
	}

	return {
		transform: `translateX(${sectionControlsOffset.value}px)`,
		willChange: 'transform'
	}
})
let sectionControlsScrollTarget: HTMLElement | null = null
let sectionControlsRafId = 0
const sectionControlsRef = ref<HTMLElement | null>(null)
type SectionPlaybackEvent = {
	startMs: number
	endMs: number
	noteIndex: number
	subNote?: number
}
const activePlaybackKeys = new Map<number, string>()
let sectionAudioContext: AudioContext | null = null
let sectionPlaybackSource: AudioBufferSourceNode | null = null
let sectionPlaybackStartedAtSec = 0
let sectionPlaybackDurationMs = 0
let sectionPlaybackAnimationFrame = 0
let sectionPlaybackRunId = 0
let sectionAudioBufferCacheKey = ''
let sectionAudioBufferCache: AudioBuffer | null = null
let sectionDebugFrameCount = 0
const beatMenuItems = computed(() =>
	songStore.beats.map((beat) => ({
		label: beat.name,
		disabled: beat.name === props.section.beat.name,
		onSelect: () => changeBeat(beat)
	}))
)

let getPlayingLength = () => {
	return getTimeOfNote() * getMaxNote();
}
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

let getMaxNote = () => {
	let maxNote = 0;

	for (let indexInstrument = 0; indexInstrument < props.section.instruments.length; indexInstrument++) {
		let instrument = props.section.instruments[indexInstrument];

		let lineNotes = instrument.noteLines.length * props.section.beat.beatsPerBar * props.section.beat.numOfGroups

		if (lineNotes > maxNote) {
			maxNote = lineNotes;
		}
	}

	return maxNote;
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

function syncPlaybackTime(offsetMs: number, followScroll = false) {
	const eventsByInstrument = playbackEventsByInstrument.value

	for (let indexInstrument = 0; indexInstrument < eventsByInstrument.length; indexInstrument++) {
		const event = findPlaybackEvent(eventsByInstrument[indexInstrument], offsetMs)
		const changed = setInstrumentPlaybackEvent(indexInstrument, event)
		const instrumentRow = instrumentsRefs.value[indexInstrument]

		if (changed && followScroll && indexInstrument === 0 && event && instrumentRow && typeof instrumentRow.scrollToNote === 'function') {
			instrumentRow.scrollToNote(event.noteIndex, props.syncNotesScroll)
		}
	}
}

function clearPlaybackHighlights() {
	for (const instrumentIndex of Array.from(activePlaybackKeys.keys())) {
		clearInstrumentPlaybackHighlight(instrumentIndex)
	}

	activePlaybackKeys.clear()
}


function getSectionPlaybackCacheKey() {
	return JSON.stringify({
		bpm: songStore.bpm,
		section: props.section
	})
}

async function getSectionAudioBuffer(decodeAudioContext?: AudioContext) {
	const cacheKey = getSectionPlaybackCacheKey()
	if (sectionAudioBufferCache && sectionAudioBufferCacheKey === cacheKey) {
		emitAudioDebug('section', 'audio buffer cache hit', {
			sectionId: props.section.id,
			duration: sectionAudioBufferCache.duration,
			length: sectionAudioBufferCache.length,
			sampleRate: sectionAudioBufferCache.sampleRate
		})
		return sectionAudioBufferCache
	}

	const startTime = performance.now()
	emitAudioDebug('section', 'building audio buffer', {
		sectionId: props.section.id,
		instruments: props.section.instruments.length,
		bpm: songStore.bpm,
		sharedDecodeContext: Boolean(decodeAudioContext)
	})
	const audioBuffer = await buildCompositionAudio(
		[{ id: props.section.id, sectionId: props.section.id, repeats: 1 }],
		[props.section],
		songStore.bpm,
		songStore,
		{ decodeAudioContext }
	)
	emitAudioDebug('section', 'audio buffer built', {
		sectionId: props.section.id,
		duration: audioBuffer.duration,
		length: audioBuffer.length,
		sampleRate: audioBuffer.sampleRate,
		elapsedMs: Math.round(performance.now() - startTime)
	})
	sectionAudioBufferCache = audioBuffer
	sectionAudioBufferCacheKey = cacheKey
	return audioBuffer
}

function ensureSectionAudioContext() {
	if (sectionAudioContext) {
		return sectionAudioContext
	}

	sectionAudioContext = getSharedAudioContext()
	return sectionAudioContext
}

function stopSectionPlaybackSource(stopAudio = true) {
	if (!sectionPlaybackSource) {
		return
	}

	const source = sectionPlaybackSource
	sectionPlaybackSource = null
	source.onended = null

	if (stopAudio) {
		try {
			source.stop()
		} catch {
		}
	}

	try {
		source.disconnect()
	} catch {
	}
}

function cancelSectionPlaybackAnimationFrame() {
	if (!sectionPlaybackAnimationFrame || typeof window === 'undefined') {
		return
	}

	cancelAnimationFrame(sectionPlaybackAnimationFrame)
	sectionPlaybackAnimationFrame = 0
}

function finishSectionPlayback(stopAudio = false) {
	cancelSectionPlaybackAnimationFrame()
	stopSectionPlaybackSource(stopAudio)
	playing.value = false
	songStore.playing = false
	clearPlaybackHighlights()
}

function runSectionPlaybackFrame(runId: number) {
	if (!playing.value || runId !== sectionPlaybackRunId || sectionPlaybackDurationMs <= 0) {
		return
	}

	const elapsedMs = sectionAudioContext ? Math.max(0, (sectionAudioContext.currentTime - sectionPlaybackStartedAtSec) * 1000) : 0

	if (!songStore.repeat && elapsedMs >= sectionPlaybackDurationMs) {
		syncPlaybackTime(sectionPlaybackDurationMs - 0.001, props.horizontalView)
		finishSectionPlayback(true)
		return
	}

	const playheadMs = songStore.repeat ? elapsedMs % sectionPlaybackDurationMs : Math.min(elapsedMs, sectionPlaybackDurationMs)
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
	syncPlaybackTime(playheadMs, props.horizontalView)
	sectionPlaybackAnimationFrame = requestAnimationFrame(() => runSectionPlaybackFrame(runId))
}

async function startSectionPlaybackWithWebAudio(runId: number) {
	emitAudioDebug('section', 'web audio playback start', { sectionId: props.section.id })
	emitAudioDebug('section', 'audio session playback request', { sectionId: props.section.id, ...configurePlaybackAudioSession() })
	const audioContext = ensureSectionAudioContext()
	if (!audioContext) {
		throw new Error('AudioContext is not available')
	}

	audioContext.onstatechange = () => emitAudioDebug('section', 'web audio state changed', { sectionId: props.section.id, ...getAudioContextDiagnostics(audioContext) })
	emitAudioDebug('section', 'web audio unlock begin', { sectionId: props.section.id, ...getAudioContextDiagnostics(audioContext) })
	const unlockResult = await unlockAudioContext(audioContext)
	emitAudioDebug('section', 'web audio unlock result', { sectionId: props.section.id, ...unlockResult })
	if (audioContext.state !== 'running') {
		throw new Error(`AudioContext did not start: ${audioContext.state}`)
	}
	const audioBuffer = await getSectionAudioBuffer(audioContext)

	if (runId !== sectionPlaybackRunId || !playing.value) {
		emitAudioDebug('section', 'web audio start aborted after buffer', { sectionId: props.section.id, runId, sectionPlaybackRunId, playing: playing.value })
		return
	}

	const source = audioContext.createBufferSource()
	source.buffer = audioBuffer
	source.loop = songStore.repeat
	source.connect(audioContext.destination)
	source.onended = () => {
		if (!songStore.repeat && runId === sectionPlaybackRunId) {
			finishSectionPlayback(false)
		}
	}

	sectionPlaybackSource = source
	sectionPlaybackStartedAtSec = audioContext.currentTime + 0.02
	syncPlaybackTime(0, props.horizontalView)
	source.start(sectionPlaybackStartedAtSec)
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
		finishSectionPlayback(true)
		return
	}

	try {
		await startSectionPlaybackWithWebAudio(runId)
	} catch (error) {
		console.error('Error playing section:', error)
		emitAudioDebug('section', 'playback error', { sectionId: props.section.id, message: error instanceof Error ? error.message : String(error) })

		if (runId === sectionPlaybackRunId) {
			finishSectionPlayback(true)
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
	stopSectionPlaybackSource(true)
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

	emit('update:section', Object.assign(props.section, { beat: pendingBeat.value }))

	for (const instrument of props.section.instruments) {
		instrument.noteLines = [generateNewLine(pendingBeat.value.numOfGroups, pendingBeat.value.beatsPerBar)]
	}

	showConfirmBeatModal.value = false
	pendingBeat.value = null
}

function syncInstrumentNotesScroll(sourceIndex: number, scrollLeft: number) {
	if (props.syncNotesScroll) {
		sectionControlsOffset.value = Math.max(0, scrollLeft)
	}

	if (!props.syncNotesScroll) {
		return
	}

	instrumentsRefs.value.forEach((rowRef, index) => {
		if (index === sourceIndex || !rowRef || typeof rowRef.setNotesScrollLeft !== 'function') {
			return
		}

		rowRef.setNotesScrollLeft(scrollLeft)
	})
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

function handleSectionControlsScroll() {
	if (!sectionControlsScrollTarget) {
		return
	}

	if (!sectionControlsScrollTarget.isConnected) {
		bindSectionControlsScroll()
		return
	}

	if (sectionControlsRafId) {
		return
	}

	sectionControlsRafId = requestAnimationFrame(() => {
		updateSectionControlsOffset()
		sectionControlsRafId = 0
	})
}

function updateSectionControlsOffset() {
	if (!props.horizontalView || !sectionControlsRef.value) {
		sectionControlsOffset.value = 0
		return
	}

	if (props.syncNotesScroll) {
		if (sectionControlsScrollTarget) {
			sectionControlsOffset.value = Math.max(0, sectionControlsScrollTarget.scrollLeft)
		}
		return
	}
	if (!sectionControlsScrollTarget) {
		sectionControlsOffset.value = 0
		return
	}

	const deltaScroll = sectionControlsScrollTarget.scrollLeft - sectionControlsBaseScrollLeft.value
	sectionControlsOffset.value = Math.max(0, deltaScroll - sectionControlsPinThreshold.value)
}

function unbindSectionControlsScroll() {
	if (!sectionControlsScrollTarget) {
		return
	}

	sectionControlsScrollTarget.removeEventListener('scroll', handleSectionControlsScroll)
	sectionControlsScrollTarget = null
}

function bindSectionControlsScroll() {
	unbindSectionControlsScroll()
	sectionControlsOffset.value = 0

	if (!props.horizontalView) {
		return
	}

	nextTick(() => {
		const target = parentRef.value?.closest('[data-notes-scroll-root]') as HTMLElement | null
		if (!target) {
			return
		}

		sectionControlsScrollTarget = target
		sectionControlsBaseScrollLeft.value = target.scrollLeft
		sectionControlsPinThreshold.value = Math.max(0, sectionControlsRef.value?.getBoundingClientRect().left ?? 0) - SECTION_LEFT_BLEED_PX
		updateSectionControlsOffset()
		target.addEventListener('scroll', handleSectionControlsScroll, { passive: true })
	})
}

let createInstrument = (indexInstrument: number) => {

	emit('update:section', Object.assign(props.section, {
		instruments: [
			...props.section.instruments, {
				alias: songStore.instruments[indexInstrument].name,
				id: createId(),
				lines: 1,
				vol: 1,
				type: indexInstrument,
				noteLines: [generateNewLine(props.section.beat.numOfGroups, props.section.beat.beatsPerBar)]

			}
		]
	})
	)
}




let props = defineProps({
	section: {
		type: Object as PropType<Section>,
		required: true,
	},
	horizontalView: {
		type: Boolean,
		required: true,
	},
	syncNotesScroll: {
		type: Boolean,
		required: true,
	}
})

let instruments = computed({
	get: () => props.section.instruments,
	set: (value) => emit('update:section', Object.assign(props.section, { instruments: value }))
})

let emit = defineEmits(['update:section'])

let parentRef = ref<HTMLElement | undefined>(undefined)

watch(() => [props.horizontalView, props.syncNotesScroll], bindSectionControlsScroll, { immediate: true })

watch(() => songStore.repeat, (repeat) => {
	if (sectionPlaybackSource) {
		sectionPlaybackSource.loop = repeat
	}
})

onBeforeUnmount(() => {
	pause()
	clearPlaybackHighlights()
	unbindSectionControlsScroll()
	if (sectionControlsRafId) {
		cancelAnimationFrame(sectionControlsRafId)
		sectionControlsRafId = 0
	}
	if (typeof window !== 'undefined') {
		window.removeEventListener('resize', bindSectionControlsScroll)
		window.removeEventListener('orientationchange', bindSectionControlsScroll)
	}
})

onMounted(() => {
	if (typeof window === 'undefined') {
		return
	}

	window.addEventListener('resize', bindSectionControlsScroll)
	window.addEventListener('orientationchange', bindSectionControlsScroll)
	nextTick(() => {
		bindSectionControlsScroll()
	})
})

// dragAndDrop({
// 	parent: parentRef,
// 	values: instruments,
// 	dragHandle: ".instrument-handle",
// })


defineExpose({
	getPlayingLength,
	play,
	pause,
	syncPlaybackTime,
	clearPlaybackHighlights,
	idSection: () => props.section.id
})
</script>

<style></style>

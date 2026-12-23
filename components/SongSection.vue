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
						data-tour="play-section"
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
				<BarTools v-if="picked && !reading" v-model:open="repeating" :section="section" :from="picked.from" :to="picked.to"
					:row-pulses="cut.rowPulses" :can-undo="!!history.length"
					@change="change" @resize="resizeRows(range(picked.from, picked.to), $event)"
					@duplicate="duplicatePicked" @remove="removeBars(picked.from, picked.to)" @undo="undo" @close="() => { picked = undefined }" />
				<div ref="toolbar" v-show="!reading && !picked" class="writing-dock"></div>
				<div class="ensemble">
					<div class="score-line" :class="{ single: solo }" :style="{ gridTemplateColumns: gridColumns, columnGap: mobile && !horizontalView ? undefined : songStore.noteSpacing + 'px' }">
						<template v-if="barNumbers">
							<div v-for="(pulses, row) in cut.rowPulses" :key="'bar-' + row" class="bar-gutter"
								:class="barClass(row)" :style="barStyle(row, pulses)" @keydown="moveBarFocus">
								<template v-for="range in [repeatFrom(row)]" :key="'rep-' + row">
									<button v-if="range && !reading" type="button" class="repeat-chip" title="Cambiar repetición"
										:aria-label="`Compases ${range.from + 1}–${range.to + 1}: suenan ${range.times} veces`"
										@click="openRepeat(range.from, range.to)">
										×{{ range.times }}<span v-if="currentPass?.index === range.index"> · {{ currentPass.pass }}/{{ range.times }}</span>
									</button>
									<span v-else-if="range" class="repeat-chip">×{{ range.times }}<span v-if="currentPass?.index === range.index"> · {{ currentPass.pass }}/{{ range.times }}</span></span>
								</template>
								<span v-if="reading" class="bar-number">{{ row + 1 }}</span>
								<button v-else type="button" class="bar-number" :data-row="row" :tabindex="row === Math.min(barFocus, cut.rows - 1) ? 0 : -1"
									:aria-pressed="isPicked(row)" :aria-label="`Compás ${row + 1}`"
									title="Elegir compás" @click="pickBar(row)" @focus="barFocus = row">{{ row + 1 }}</button>
							</div>
						</template>
						<InstrumentRow
							v-for="(instrument, index) in section.instruments"
							:key="instrument.id" :ref="instrumentsRefs.set"
							v-show="!solo || instrument === active"
							v-model:mode="mode"
							v-model:editing="editing"
							:instrument="instrument" :beat="section.beat" :cut="cut" :layout="layout" :color-by="colorBy" :reading="reading"
							:toolbar="toolbar" :horizontal-view="horizontalView" :overview="overview"
							:hidden="hiddenCopies[index]" :leads="leads[index]"
							:one-voice="oneVoice" :active="instrument === active" :marked="!oneVoice && instrument === active && (!reading || view !== 0)"
							:show-hands="editing || showHands"
							:columns="columns" :track="solo ? 0 : index" :tracks="solo ? 1 : section.instruments.length" :offset="gutter ? 1 : 0"
							@activate="activate(instrument.id)"
							@update:instrument="update(index,$event)"
							@duplicate="duplicateInstrument(index)"
							@move="moveInstrument(index, $event)"
							@remove="change({...section, instruments: section.instruments.filter((_,i)=>i!==index)}, 'Instrumento borrado')"
							:can-undo="!!history.length" @undo="undo" @checkpoint="onEdit"
							@add-row="change(addBars(section))" @remove-row="removeBars(cut.rows - 1, cut.rows - 1)"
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

		<UModal v-model:open="showCompact" title="Compactar compases repetidos"
			description="Los compases idénticos seguidos, con sus golpes y manos en todos los instrumentos, se escriben una vez con su repetición.">
			<template #body>
				<template v-if="compact">
					<p class="mb-3 text-lg font-bold">{{ compact.before }} → {{ compact.after }} compases escritos</p>
					<ul class="mb-4 grid gap-1">
						<li v-for="range in compact.repeats" :key="range.from">
							{{ range.from === range.to ? `Compás ${range.from + 1}` : `Compases ${range.from + 1}–${range.to + 1}` }} <strong>×{{ range.times }}</strong>
						</li>
					</ul>
					<p class="mb-4 text-sm text-slate-600">Suena exactamente igual. Los números son los que tendrán los compases después de compactar.</p>
				</template>
				<div class="flex justify-end gap-2">
					<UButton color="neutral" variant="ghost" @click="() => { showCompact = false }">Cancelar</UButton>
					<UButton @click="applyCompact">Compactar</UButton>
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
import { computed, nextTick, onBeforeUnmount, type PropType, ref, shallowRef, watch } from 'vue';
import { useEventListener, useTemplateRefsList } from '@vueuse/core'
import { generateNewLine } from '../utils/lines'

import { createId } from '@/utils/id';
import { prepareScore } from '@/utils/compositionAudio';
import { getPlayedDurationMs, getRowMeter, getSectionCut, getSectionWindow } from '@/utils/sectionCut';
import { pruneSticking } from '@/utils/sticking';
import { getHiddenCopies, getLinks, syncLinks } from '@/utils/linkedBars';
import { addBars, deleteRows, duplicateRows, findCompactRepeats, getPlayOrder, getRowRepeats } from '@/utils/rowRepeats';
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
const colorBy = computed(() => reading.value ? songStore.colorBy : 'none')
const shownVoices = computed(() => solo.value ? [active.value] : props.section.instruments)
type LegendItem = { key: string, label: string, title?: string, tone?: 'D' | 'I', color?: string, symbol?: PossibleInstrumentNote }
const legend = computed((): LegendItem[] => {
	if (colorBy.value === 'hands') {
		return props.section.instruments.some(track => (!solo.value || track === active.value) && track.sticking)
			? [{ key: 'D', label: 'Derecha', tone: 'D' }, { key: 'I', label: 'Izquierda', tone: 'I' }] : []
	}
	if (colorBy.value !== 'hits') return []
	// Instruments share most strokes, so each one is listed once.
	const items = new Map<string, LegendItem>()
	for (const { type, noteLines } of shownVoices.value) {
		const used = new Set(noteLines.flat(3))
		songStore.instruments[type].possibleNotes.forEach((note, index) => {
			const key = [note.printSymbol, note.icon, note.contact, note.color].join('|')
			if (index && used.has(index) && !items.has(key)) items.set(key, { key, label: note.printSymbol, title: note.manoteo, symbol: note, color: note.color })
		})
	}
	return [...items.values()]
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
	return { lines, starts, meters, total: start, repeats: repeats.value }
})
// Bar numbers pick bars and hold the repeat brackets. Stacked views keep them in a narrow column on the left
// (the gutter); the horizontal view puts each one under its bar. Single-voice reading on a phone is a wrapping
// flex line with no room for either, so repeats are marked on the bar lines there, as in the horizontal view.
const barNumbers = computed(() => props.horizontalView || !(oneVoice.value && props.mobile && reading.value))
const gutter = computed(() => barNumbers.value && !props.horizontalView)
const gridColumns = computed(() => {
	const count = props.horizontalView ? Math.max(1, layout.value.total) : columns.value
	const width = props.horizontalView ? props.section.beat.beatsPerBar * 46 + 'px' : 'minmax(0,1fr)'
	return (gutter.value ? '32px ' : '') + (oneVoice.value ? '' : props.horizontalView ? '98px' : props.mobile ? 'clamp(76px, 20%, 86px)' : '116px') + ' repeat(' + count + ',' + width + ')'
})

const repeats = computed(() => getRowRepeats(props.section))
function repeatFrom(row: number) {
	const index = repeats.value.findIndex(range => range.from === row)
	return index < 0 ? undefined : { ...repeats.value[index], index }
}
const tracks = computed(() => solo.value ? 1 : props.section.instruments.length)
// Copies left unwritten. The horizontal view keeps them: hiding one there would only leave a hole.
const hiddenCopies = computed(() => songStore.showCopies || props.horizontalView
	? props.section.instruments.map(() => new Set<number>())
	: getHiddenCopies(props.section.instruments, shownVoices.value))
// The top voice written in each bar carries the beat count and the time signature.
const leads = computed(() => {
	const sets = props.section.instruments.map(() => new Set<number>())
	for (let row = 0; row < cut.value.rows; row++) {
		const first = props.section.instruments.findIndex((instrument, i) => shownVoices.value.includes(instrument) && !hiddenCopies.value[i].has(row))
		sets[first]?.add(row)
	}
	return sets
})
// While an unwritten copy sounds, its original lights up: { copy's note: original's note }.
const writtenNotes = computed(() => props.section.instruments.map((instrument, i) => {
	const notes = new Map<number, number>()
	if (!hiddenCopies.value[i].size) return notes
	const links = getLinks(instrument)
	const starts: number[] = []
	let total = 0
	for (const line of instrument.noteLines) {
		starts.push(total)
		total += line.flat().length
	}
	for (const row of hiddenCopies.value[i]) {
		const source = links.get(row)!
		instrument.noteLines[row].flat().forEach((_, n) => notes.set(starts[row] + n, starts[source] + n))
	}
	return notes
}))
function barStyle(row: number, pulses: number) {
	if (props.horizontalView) return { gridRow: tracks.value + 1, gridColumn: `${(oneVoice.value ? 1 : 2) + layout.value.starts[row]} / span ${pulses}` }
	const span = Math.ceil(pulses / columns.value) * tracks.value
	return { gridColumn: 1, gridRow: `${layout.value.lines[row] * tracks.value + 1} / span ${span}` }
}
function barClass(row: number) {
	const range = repeats.value.find(r => r.from <= row && row <= r.to)
	return { 'bar-foot': props.horizontalView, repeat: !!range, 'repeat-first': range?.from === row, 'repeat-last': range?.to === row, picked: isPicked(row) }
}
// The bar numbers are one stop for Tab; the arrow keys move between them.
const barFocus = ref(0)
const barKeys: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }
function moveBarFocus(event: KeyboardEvent) {
	const line = (event.target as HTMLElement).closest('.bar-number') && (event.currentTarget as HTMLElement).closest('.score-line')
	const last = cut.value.rows - 1
	const target = event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key in barKeys ? barFocus.value + barKeys[event.key] : undefined
	if (!line || target === undefined) return
	event.preventDefault()
	barFocus.value = Math.max(0, Math.min(last, target))
	nextTick(() => line.querySelector<HTMLElement>(`.bar-number[data-row="${barFocus.value}"]`)?.focus())
}

// Bars picked by their number, to repeat, duplicate or change their pulses together.
const picked = ref<{ from: number, to: number }>()
function isPicked(row: number) {
	return !!picked.value && picked.value.from <= row && row <= picked.value.to
}
function pickBar(row: number) {
	const current = picked.value
	repeating.value = false
	if (current && current.from === current.to && current.from !== row) picked.value = { from: Math.min(current.from, row), to: Math.max(current.to, row) }
	// Once a stretch is picked, another number starts again from there.
	else picked.value = current && current.from === current.to ? undefined : { from: row, to: row }
}
const repeating = ref(false)
function openRepeat(from: number, to: number) {
	picked.value = { from, to }
	repeating.value = true
}
function range(from: number, to: number) {
	return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}
function duplicatePicked() {
	if (!picked.value) return
	const { from, to } = picked.value
	change(duplicateRows(props.section, from, to))
	picked.value = { from: to + 1, to: to + 1 + to - from }
}
function removeBars(from: number, to: number) {
	const hasHits = props.section.instruments.some(({ noteLines }) => noteLines.slice(from, to + 1).flat(3).some(Boolean))
	picked.value = undefined
	change(deleteRows(props.section, from, to), hasHits ? (from === to ? `Compás ${from + 1} borrado` : `Compases ${from + 1}–${to + 1} borrados`) : undefined)
}

// One undo for the whole section: hits, hands, bars, repeats, meter and instruments.
const history = shallowRef<Section[]>([])
function checkpoint() {
	const { section } = props
	history.value = [...history.value.slice(-49), { ...section, instruments: section.instruments.map(instrument => ({ ...instrument })) }]
}
// Every change to the section other than writing hits goes through here. `lost` says what was
// written over or deleted, so the user can bring it back on the spot.
function change(section: Section, lost?: string) {
	checkpoint()
	const step = history.value.at(-1)
	emit('update:section', section)
	if (lost) toast.add({ title: lost, actions: [{ label: 'Deshacer', color: 'neutral', variant: 'outline', onClick: () => { if (history.value.at(-1) === step) undo() } }] })
}
function undo() {
	const last = history.value.at(-1)
	if (!last) return
	history.value = history.value.slice(0, -1)
	// Names and volumes are not undo steps, so they stay as they are now.
	const now = new Map(props.section.instruments.map(instrument => [instrument.id, instrument]))
	emit('update:section', { ...last, name: props.section.name, instruments: last.instruments.map(instrument => {
		const { alias, vol } = now.get(instrument.id) ?? instrument
		return { ...instrument, alias, vol }
	}) })
}
// Writing hits puts the bars down and brings the writing tools back.
function onEdit() {
	checkpoint()
	picked.value = undefined
}

const showCompact = ref(false)
const compact = shallowRef<ReturnType<typeof findCompactRepeats>>()
function openCompact() {
	const result = findCompactRepeats(props.section)
	if (!result.repeats.length) {
		toast.add({ title: 'No hay compases repetidos seguidos', description: 'Todos los compases ya están escritos una sola vez.' })
		return
	}
	compact.value = result
	showCompact.value = true
}
function applyCompact() {
	if (compact.value) change(compact.value.section)
	showCompact.value = false
}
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
// Reading on a computer: Escape or a click on an empty spot goes back to every voice unmarked.
useEventListener('keydown', event => {
	if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || props.mobile || !reading.value) return
	// While it sounds, Escape only stops the playback; with a menu open, it only closes the menu (hence the capture).
	if (playing.value || songStore.playing || document.querySelector(':is([role="dialog"], [role="menu"], [role="listbox"]):not([data-state="closed"])')) return
	view.value = 0
}, { capture: true })
useEventListener('click', event => {
	if (props.mobile || !reading.value || view.value !== 1) return
	if ((event.target as HTMLElement).closest('.score-group, .section-mixer, button, a, input, label, select, [role="dialog"], [role="menu"], [role="listbox"], [role="slider"]')) return
	view.value = 0
})
function update(index: number, instrument: Instrument) {
	const instruments = props.section.instruments.slice()
	// Copies follow their original whatever changed it: a hit, a hand, undo or a resized pulse.
	instruments[index] = syncLinks(instrument)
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
	// Position in the order bars sound, to tell which pass of a repeat is playing.
	step: number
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
watch([() => props.section.id, reading], () => { picked.value = undefined })
watch(() => cut.value.rows, rows => { if (picked.value && picked.value.to >= rows) picked.value = undefined })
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
		}],
		[{ label: 'Compactar compases repetidos', icon: 'i-lucide-fold-vertical', onSelect: openCompact }]
	]
})

// A bar's pulses are its groups: resize those bars in every instrument so they stay aligned.
function resizeRow(row: number, pulses: number) {
	resizeRows([row], pulses)
}
function resizeRows(rows: number[], pulses: number) {
	const { beatsPerBar } = props.section.beat
	const instruments = props.section.instruments.map(instrument => {
		if (rows.every(row => !instrument.noteLines[row] || instrument.noteLines[row].length === pulses)) return instrument
		const noteLines = instrument.noteLines.map((line, row) => !rows.includes(row) || line.length === pulses ? line
			: line.length > pulses ? line.slice(0, pulses) : [...line, ...generateNewLine(pulses - line.length, beatsPerBar)])
		return syncLinks(pruneSticking({ ...instrument, noteLines }))
	})
	const { rowBeatNames, ...section } = props.section
	const names = rowBeatNames?.slice()
	for (const row of rows) if (names?.[row]) names[row] = null
	change(names?.some(Boolean) ? { ...section, instruments, rowBeatNames: names } : { ...section, instruments })
}

function setCut(start: number, end: number) {
	const { cut: _, ...section } = props.section
	change(start || end ? { ...section, cut: { start, end } } : section)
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

const playOrder = computed(() => getPlayOrder(props.section))
const currentPass = ref<{ index: number, pass: number }>()

const playbackEventsByInstrument = computed<SectionPlaybackEvent[][]>(() => {
	return props.section.instruments.map((instrument) => {
		const events: SectionPlaybackEvent[] = []
		// Highlighted notes are the written ones: each pass of a repeat lights the same cells again.
		const firstNote: number[] = []
		let count = 0
		for (const line of instrument.noteLines) {
			firstNote.push(count)
			count += line.reduce((sum, group) => sum + group.length, 0)
		}
		let accTime = 0

		playOrder.value.forEach(({ row }, step) => {
			const noteLine = instrument.noteLines[row]
			if (!noteLine) {
				accTime += cut.value.rowPulses[row] * getTimeOfNote(1)
				return
			}
			let noteInInstrument = firstNote[row]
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
								subNote: indexSubNote,
								step
							})
							accTime += noteLong
						}
					} else {
						events.push({
							startMs: accTime,
							endMs: accTime + timeOfGroup,
							noteIndex: noteInInstrument,
							step
						})
						accTime += timeOfGroup
					}

					noteInInstrument++
				}
			}
		})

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

// The page follows the bar that sounds, never the original of an unwritten copy.
function isWritten(instrumentIndex: number, event: SectionPlaybackEvent | null) {
	return !!event && !writtenNotes.value[instrumentIndex]?.has(event.noteIndex)
}

function syncPlaybackTime(offsetMs: number) {
	const eventsByInstrument = playbackEventsByInstrument.value
	const activeIndex = props.section.instruments.indexOf(active.value)
	const followActive = solo.value || ((props.horizontalView || (reading.value && view.value === 1)) && isWritten(activeIndex, findPlaybackEvent(eventsByInstrument[activeIndex] || [], offsetMs)))
	let following = false

	for (let indexInstrument = 0; indexInstrument < eventsByInstrument.length; indexInstrument++) {
		const event = findPlaybackEvent(eventsByInstrument[indexInstrument], offsetMs)
		const written = event && { ...event, noteIndex: writtenNotes.value[indexInstrument]?.get(event.noteIndex) ?? event.noteIndex }
		const changed = setInstrumentPlaybackEvent(indexInstrument, written)
		const instrumentRow = instrumentsRefs.value[indexInstrument]

		// Follow one track at a time, handing off when a shorter instrument ends.
		if (!following && event && isWritten(indexInstrument, event) && instrumentRow && (!followActive || props.section.instruments[indexInstrument] === active.value)) {
			following = true
			if (changed) instrumentRow.scrollToNote(event.noteIndex)
			const { repeat, pass } = playOrder.value[event.step] ?? {}
			if (repeat === undefined) currentPass.value = undefined
			else if (currentPass.value?.index !== repeat || currentPass.value.pass !== pass) currentPass.value = { index: repeat, pass: pass! }
		}
	}
}

function clearPlaybackHighlights() {
	for (const instrumentIndex of Array.from(activePlaybackKeys.keys())) {
		clearInstrumentPlaybackHighlight(instrumentIndex)
	}

	activePlaybackKeys.clear()
	currentPass.value = undefined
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

	const beat = pendingBeat.value
	const { cut: _, rowBeatNames: _names, rowRepeats: _repeats, ...section } = props.section
	picked.value = undefined
	change({ ...section, beat, instruments: section.instruments.map(({ sticking: _hands, links: _links, ...instrument }) =>
		({ ...instrument, noteLines: [generateNewLine(beat.numOfGroups, beat.beatsPerBar)] })) })

	showConfirmBeatModal.value = false
	pendingBeat.value = null
}

function moveInstrument(index: number, direction: number) {
	const instruments = [...props.section.instruments]
	const [item] = instruments.splice(index, 1)
	instruments.splice(index + direction, 0, item)
	pick(item.id)
	change({ ...props.section, instruments })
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

	change({
		...props.section,
		instruments: [
			...props.section.instruments.slice(0, indexInstrument + 1),
			duplicate,
			...props.section.instruments.slice(indexInstrument + 1)
		]
	})
}

let createInstrument = (indexInstrument: number) => {
	const id = createId()
	pick(id)

	change({
		...props.section,
		instruments: [
			...props.section.instruments, {
				alias: songStore.instruments[indexInstrument].name,
				id,
				lines: 1,
				vol: 1,
				type: indexInstrument,
				// As many bars as the other voices, so they all end together.
				noteLines: (cut.value.rows ? cut.value.rowPulses : [props.section.beat.numOfGroups]).map(pulses => generateNewLine(pulses, props.section.beat.beatsPerBar))
			}
		]
	})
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

// For the guided tour and the guide: put the writing tools in a known state.
function showTools(hands: boolean) {
	picked.value = undefined
	mode.value = 'cycle'
	editing.value = hands
}

defineExpose({
	editing,
	picked,
	active,
	showTools,
	getPlayingLength,
	play,
	pause,
	syncPlaybackTime,
	clearPlaybackHighlights,
	idSection: () => props.section.id
})
</script>

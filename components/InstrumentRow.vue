<template>
	<div class="instrument" :class="'beat-' + beat.name">
		<Teleport v-if="toolbar && active && !reading" :to="toolbar">
			<PulseLens v-if="lens && lensGroup" :group="lensGroup" :row="lens.row" :pulse="lens.g"
				:first="!lensIndex" :last="lensIndex === lensPulses.length - 1"
				:sounds="sounds" :dividing="divide"
				@move="moveLens" @close="lens = undefined" @edit="editLens" />
			<div class="track-controls">
				<div class="min-w-0 flex-1">
					<UInput
						class="my-auto w-full self-center text-base"
						:model-value="instrument.alias"
						@update:model-value="emit('update:instrument', Object.assign(instrument, { alias: $event }))"
						aria-label="Nombre del instrumento"
					/>
				</div>

				<UTooltip v-if="!overview && !horizontalView" :text="editing ? 'La ampliación es para editar golpes' : lens ? 'Cerrar ampliación' : 'Ampliar pulso'">
					<UButton v-help="zoomHelp" variant="ghost" aria-label="Ampliar pulso" :aria-pressed="!!lens"
						:aria-disabled="editing || undefined" :class="{ 'zoom-unavailable': editing }"
						:icon="lens ? 'i-lucide-zoom-out' : 'i-lucide-zoom-in'"
						@click="toggleLens" />
				</UTooltip>
				<UTooltip text="Añadir compás en todas las voces">
					<UButton
						class="h-8 px-1.5 md:h-9 md:px-2"
						icon="i-lucide-plus"
						variant="ghost"
						v-help="{ title: 'Añadir compás', text: 'Añade un compás al final en todas las voces. Las que repiten siguen con su ritmo.' }"
						@click="emit('add-row')"
						aria-label="Añadir compás"
					/>
				</UTooltip>
				<UTooltip text="Quitar el último compás en todas las voces">
					<UButton
						class="h-8 px-1.5 md:h-9 md:px-2"
						icon="i-lucide-minus"
						variant="ghost"
						:disabled="(cut?.rows ?? 1) <= 1"
						v-help="{ title: 'Quitar compás', text: 'Quita el último compás en todas las voces. Puedes deshacerlo.' }"
						@click="emit('remove-row')"
						aria-label="Quitar compás"
					/>
				</UTooltip>
				<UDropdownMenu
					:items="[
						{ label: 'Volumen', icon: 'i-lucide-volume-2', onSelect: () => showVolumeModal = true },
						{ label: 'Configurar notas', icon: 'i-lucide-sliders-horizontal', onSelect: () => showDialogNotes = true },
						{ label: 'Subir instrumento', icon: 'i-lucide-arrow-up', disabled: track === 0, onSelect: () => emit('move', -1) },
						{ label: 'Bajar instrumento', icon: 'i-lucide-arrow-down', disabled: track === tracks - 1, onSelect: () => emit('move', 1) },
						{ label: 'Duplicar', icon: 'i-lucide-copy', onSelect: () => emit('duplicate') },
						{ label: 'Borrar', icon: 'i-lucide-trash-2', color: 'error', onSelect: askDelete }
					]"
				>
					<UButton
						class="h-8 px-1.5 md:h-9 md:px-2"
						icon="i-lucide-ellipsis-vertical"
						variant="ghost"
						aria-label="Más acciones del instrumento"
					/>
				</UDropdownMenu>

			</div>
			<div class="writing-actions" :class="{ hands: editing }">
				<div v-if="editing" class="hand-entry write-modes" role="group" aria-label="Modo de digitación">
					<ScoreTool label="Paso a paso" help="Toca un golpe y elige I o D. Salta solo al siguiente golpe que aún no tiene mano."
						:pressed="!manual" @activate="setManual(false)" />
					<ScoreTool label="Pincel" help="Elige I, D o el borrador y toca o arrastra sobre los golpes para pintarlos."
						:pressed="manual" @activate="setManual(true)" />
				</div>
				<div v-else class="hand-entry write-modes" role="group" aria-label="Modo de escritura">
						<ScoreTool label="Cíclico" help="Cada toque cambia el golpe de la casilla. Tras el último vuelve al silencio."
							:pressed="!paintMode && !divide" @activate="mode = 'cycle'; divide = false" />
						<ScoreTool label="Pincel" help="Elige un golpe y toca o arrastra sobre las casillas para repetirlo."
							:pressed="paintMode && !divide" @activate="mode = 'paint'; divide = false; pencil ??= 1" />
						<ScoreTool label="Dividir" help="Toca una casilla para dividirla en dos, tres o cuatro golpes, o volver a uno."
							:pressed="divide" @activate="divide = true" />
				</div>
				<button v-help="{ title: 'Deshacer', text: 'Deshace el último cambio.' }" class="undo" aria-label="Deshacer" title="Deshacer" :disabled="!canUndo" @click="emit('undo')"><UIcon name="i-lucide-undo-2" /></button>
				<template v-if="!editing">
					<div v-if="paintMode && !divide" class="sound-keys" :class="{ timba: isTimba }" role="group" aria-label="Golpes">
						<span>Golpes</span>
						<!-- El borrador va al final, como en Digitación -->
						<template v-for="index in paletteOrder" :key="index">
							<button v-if="index" v-help="{ title: sounds[index].manoteo || sounds[index].printSymbol, text: 'Toca o arrastra sobre las casillas para pintar este golpe.' }"
								:title="sounds[index].manoteo || sounds[index].printSymbol"
								:aria-pressed="pencil === index" :style="songStore.colorBy === 'hits' && sounds[index].color ? { color: sounds[index].color } : undefined"
								@click="pencil = index; mode = 'paint'; divide = false">
								<ManoteoIcon v-if="sounds[index].contact" :contact="sounds[index].contact" />
								<UIcon v-else-if="isTimba" :name="sounds[index].icon" aria-hidden="true" />
								<span>{{ sounds[index].contact ? sounds[index].printSymbol[0] : sounds[index].printSymbol }}</span>
							</button>
							<button v-else class="eraser" v-help="{ title: 'Borrador', text: 'Con el borrador activo, toca o arrastra sobre las casillas para dejarlas en silencio.' }"
								aria-label="Borrador" title="Borrador" :aria-pressed="pencil === 0"
								@click="pencil = 0; mode = 'paint'; divide = false">
								<UIcon name="i-lucide-eraser" aria-hidden="true" />
							</button>
						</template>
					</div>
				</template>
				<HandPass v-if="editing && !manual" :hits="hits" :selected="activeHit" :sticking="instrument.sticking"
					@select="paintHit" @change="changeHand"
					@fill="fillHands" @alternate="record(alternateHands(instrument, $event))"
					@invert="record(invertHands(instrument))" />
				<StickingEditor v-if="editing && manual" v-model:brush="brush"
					:has-hits="!!hits.length" :has-pending="hits.some(key => !instrument.sticking?.[key])" :can-invert="!!instrument.sticking"
					@fill="fillHands" @alternate="record(alternateHands(instrument, $event))"
					@invert="record(invertHands(instrument))" />
			</div>
		</Teleport>

		<template v-for="(line, row) in instrument.noteLines" :key="row">
			<template v-for="(group, g) in line" :key="g">
				<button v-if="!oneVoice && !hidden.has(row) && (horizontalView ? !row && !g : g % columns === 0)" class="voice-label"
					:class="{ marked, leads: leads.has(row), 'has-link': !horizontalView && !g && (links.has(row) || unwritten.has(row)) }" :style="{gridRow: gridRow(row,g), gridColumn: 1 + (offset ?? 0)}"
					:title="reading && marked && tracks > 1 ? `${instrument.alias}: pulsa para quitar la selección` : instrument.alias" @click="emit('activate')">{{ name }}</button>
				<!-- Stacked rows keep the link mark beside the voice name, clear of the cells. -->
				<LinkBadge v-if="!oneVoice && !horizontalView && !g && !hidden.has(row) && (links.has(row) || unwritten.has(row))" class="in-label" :name="name" :row="row" :source="links.get(row) ?? row" :copies="unwritten.get(row)" :rows="cut?.rows" :reading="reading"
					:style="{ gridRow: gridRow(row, g), gridColumn: 1 + (offset ?? 0) }"
					@go="goToBar" @unlink="unlink" />
				<div v-show="!hidden.has(row)" :data-group="row+'-'+g" class="score-group" :data-count="leads.has(row) ? g+1 : undefined"
					:title="links.has(row) ? `${name}: igual que el compás ${links.get(row)! + 1}` : undefined"
					:data-meter="leads.has(row) && !g ? layout?.meters[row] : undefined"
					:data-times="!offset && track === 0 && g === line.length - 1 ? layout?.repeats.find(r => r.to === row)?.times : undefined"
					:class="{ magnified: active && lens?.row === row && lens.g === g, marked, downbeat: !g, shaded: g%2, 'cut-pulse': cut && isCutPulse(cut, row, g),
						'linked': links.has(row),
						'repeat-open': !offset && !g && layout?.repeats.some(r => r.from === row),
						'repeat-close': !offset && g === line.length - 1 && layout?.repeats.some(r => r.to === row) }"
					:style="{ flexBasis: pulseWidths[row]?.[g], gridRow: gridRow(row,g), gridColumn: (oneVoice ? 1 : 2) + (offset ?? 0) + (horizontalView ? (layout?.starts[row] ?? row * beat.numOfGroups) + g : g % columns) }"
					@pointerdown="startStroke" @pointermove="moveStroke"
					@pointerup="endStroke" @pointercancel="endStroke" @lostpointercapture="endStroke"
					@click.capture="intercept($event,row,g)">
					<Note v-for="(note, i) in group" :key="i" :ref="notesRefs.set"
						:note="note" :reading="reading || !active || overview || !!lens || divide || (paintMode && !editing && pencil === undefined)" :editing="editing && active"
						:sticking="showHands ? instrument.sticking : undefined"
						:hand-colors="colorBy === 'hands' ? instrument.sticking : undefined" :hit-colors="colorBy === 'hits'" :position="row+':'+g+':'+i+':'"
						:selected="manual ? undefined : activeHit" :painting="!!brush"
						:pencil="active && paintMode && !editing ? pencil : undefined"
						@select="paintHit" :index="g * (beat.name === '6/8' ? 2 : 1)"
						:instrument-index="instrument.type" @update:note="updateInstrument(row,g,i,$event)" />
					<LinkBadge v-if="!g && links.has(row) && oneVoice" class="in-gap" :name="name" :row="row" :source="links.get(row)!" :reading="reading"
						@go="goToBar" @unlink="unlink" />
				</div>
			</template>
		</template>
		<UModal v-model:open="splitting" title="Dividir posición" description="Elige cuántos golpes caben en la posición. Al reducir se eliminan los últimos.">
			<template #body>
				<div class="flex gap-2">
					<UButton v-for="count in 4" :key="count" class="flex-1 justify-center" @click="split(count)">{{ count === 1 ? 'Unir' : count }}</UButton>
				</div>
			</template>
		</UModal>
		<UModal
			v-model:open="showDialogNotes"
			title="Cambio de compases"
			description="Ajusta los pulsos de cada línea (2/4, 5/4…) y las notas de cada pulso."
		>
			<template #body>
				<div
					v-for="(noteLine, index) in instrument.noteLines"
					:key="index"
					class="mb-3"
				>
					<div class="mb-2 flex items-center justify-between gap-3">
						<p>Línea {{ index + 1 }}</p>
						<label class="flex items-center gap-2 text-xs">Pulsos
							<select class="rounded border border-slate-300 bg-white px-2 py-1" :value="noteLine.length"
								:aria-label="`Pulsos de la línea ${index + 1}`"
								@change="resizeRow(index, $event)">
								<option v-for="n in 8" :key="n" :value="n">{{ n }}</option>
							</select>
						</label>
					</div>
					<div class="grid grid-cols-4 gap-5">
						<div
							v-for="(group, indexGroup) in noteLine"
							:key="indexGroup"
						>
							<label class="mb-1 block text-xs">Grupo {{ indexGroup + 1 }}</label>
							<input
								type="number"
								class="w-full rounded border border-slate-300 bg-white px-2 py-1"
								:value="group.length"
								@input="resizeGroup(index, indexGroup, $event)"
							/>
						</div>
					</div>
				</div>
				<div class="mt-4 flex justify-end">
					<UButton
						color="primary"
						@click="() => { showDialogNotes = false }"
					>OK</UButton>
				</div>
			</template>
		</UModal>

		<UModal
			v-model:open="showDeleteInstrumentModal"
			title="Borrar instrumento"
			description="Esta acción eliminará el instrumento de la sección."
		>
			<template #body>
				<div class="grid gap-3">
					<p>¿Estás seguro que quieres eliminar este instrumento?</p>
					<div class="flex justify-end gap-2">
						<UButton
							color="neutral"
							variant="ghost"
							@click="() => { showDeleteInstrumentModal = false }"
						>Cancelar</UButton>
						<UButton
							color="error"
							@click="confirmDeleteInstrument"
						>Borrar</UButton>
					</div>
				</div>
			</template>
		</UModal>

		<UModal
			v-model:open="showVolumeModal"
			title="Volumen"
			:ui="{ content: 'sm:max-w-xs' }"
		>
			<template #body>
				<div class="grid gap-4">
					<div class="flex items-center gap-3">
						<UButton
							:icon="instrument.vol !== 0 ? 'i-lucide-volume-2' : 'i-lucide-volume-x'"
							variant="ghost"
							:aria-label="instrument.vol !== 0 ? 'Silenciar' : 'Activar sonido'"
							@click="toggleMute"
						/>
						<USlider
							class="min-w-0 flex-1"
							:model-value="instrument.vol"
							:min="0"
							:max="1"
							:step="0.01"
							aria-label="Volumen"
							@update:model-value="onVolumeInput"
						/>
						<span class="w-8 text-right text-sm tabular-nums">{{ Math.round(instrument.vol * 100) }}%</span>
					</div>
				</div>
			</template>
		</UModal>
	</div>
</template>

<script setup lang="ts">
import { type Beat, type Instrument, type RowRepeat } from '../stores/songStore'
import { alternateHands, invertHands, hitKeys, pruneSticking, type Sticking, type StickingBrush } from '../utils/sticking'
import Note from './NoteBox.vue'
import type { HoldHelp } from '../plugins/hold-help'
import { useTemplateRefsList } from '@vueuse/core'
import { isCutPulse, type getSectionCut } from '../utils/sectionCut'
import { getLinks, unlinkRows } from '../utils/linkedBars'

const songStore = useSongStore()

const props = defineProps<{
	instrument: Instrument
	beat: Beat
	cut?: ReturnType<typeof getSectionCut>
	layout?: { lines: number[], starts: number[], meters: (string | undefined)[], repeats: RowRepeat[] }
	// Columns before this instrument's own (the bar numbers).
	offset?: number
	colorBy?: 'none' | 'hands' | 'hits'
	reading: boolean
	horizontalView: boolean
	active: boolean
	marked: boolean
	oneVoice: boolean
	// Bars of this voice that are copies and are not written, and bars where it is the top voice.
	hidden: Set<number>
	leads: Set<number>
	overview: boolean
	showHands: boolean
	toolbar?: HTMLElement
	canUndo: boolean
	columns: number
	track: number
	tracks: number
}>()
const mode = defineModel<'paint' | 'cycle'>('mode')
const paintMode = computed(() => mode.value === 'paint')
const pencil = ref<number>()
const sounds = computed(() => songStore.instruments[props.instrument.type].possibleNotes)
const isTimba = computed(() => sounds.value.some(sound => sound.manoteo))
const paletteOrder = computed(() => [...sounds.value.keys()].slice(1).concat(0))
const divide = ref(false)
const splitting = ref(false)
let target = [0, 0, 0]
// En lectura individual podemos repartir el ancho sin desalinear otras voces.
const pulseWidths = computed(() => {
	if (!props.oneVoice || !props.reading || props.horizontalView) return []
	return props.instrument.noteLines.map(line => {
		const counts = line.map(group => group.flat().length)
		const total = counts.reduce((sum, n) => sum + n, 0)
		return counts.map(n => 'calc(' + (100 * n / total) + '% - 0.1px)')
	})
})
function gridRow(row: number, group: number) {
	if (props.horizontalView) return props.track + 1
	const line = props.layout?.lines[row] ?? row * Math.ceil(props.beat.numOfGroups / props.columns)
	return (line + Math.floor(group / props.columns)) * props.tracks + props.track + 1
}

// A stroke is confined to the active instrument, even across pulse boundaries.
let stroke: { pointer: number, recorded: boolean, last?: string, x: number, y: number, draft: Instrument } | undefined
const paintReady = computed(() => props.active && !props.reading && !props.overview && !lens.value && !divide.value &&
	(editing.value ? !!brush.value : paintMode.value && pencil.value !== undefined))

function startStroke(event: PointerEvent) {
	if (!paintReady.value || !event.isPrimary || event.button !== 0) return
	const target = event.target as HTMLElement
	if (!target.closest('.paintable')) return
	const group = event.currentTarget as HTMLElement
	group.setPointerCapture(event.pointerId)
	stroke = { pointer: event.pointerId, recorded: false, x: event.clientX, y: event.clientY, draft: props.instrument }
	moveStroke(event)
}

function moveStroke(event: PointerEvent) {
	if (!stroke || stroke.pointer !== event.pointerId || !paintReady.value) return
	const root = (event.currentTarget as HTMLElement).closest('.instrument')
	// Pointer events may be farther apart than two neighbouring subdivisions.
	const { x, y } = stroke
	const dx = event.clientX - x
	const dy = event.clientY - y
	const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6))
	const before = stroke.draft
	for (let i = 1; i <= steps; i++) {
		paintAt(root, x + dx * i / steps, y + dy * i / steps)
	}
	stroke.x = event.clientX
	stroke.y = event.clientY
	if (before !== stroke.draft) emit('update:instrument', stroke.draft)
}

function paintAt(root: Element | null, x: number, y: number) {
	if (!stroke) return
	const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('.paintable')
	const key = cell?.dataset.hit
	if (!key || cell?.closest('.instrument') !== root || key === stroke.last) return
	stroke.last = key
	if (editing.value) return paintHit(key)
	const [r, g, i, sub] = key.split(':').map(Number)
	const old = stroke.draft.noteLines[r][g][i]
	const sound = pencil.value!
	updateInstrument(r, g, i, Array.isArray(old) ? old.map((v, j) => j === sub ? sound : v) : sound)
}

function endStroke(event: PointerEvent) {
	if (stroke?.pointer === event.pointerId) stroke = undefined
}

const lens = ref<{row: number, g: number}>()
const zoomHelp = { title: 'Ampliar pulso', text: 'Muestra un pulso en grande para editar sus golpes y subdivisiones con más espacio, sin perder de vista el compás. Está disponible en Golpes.' }
const holdHelp = useState<HoldHelp | undefined>('hold-help')
function toggleLens() {
	if (editing.value) holdHelp.value = zoomHelp
	else lens.value = lens.value ? undefined : {row:0,g:0}
}
const lensGroup = computed(() => lens.value && props.instrument.noteLines[lens.value.row]?.[lens.value.g])
watch([() => props.columns, () => props.horizontalView, () => props.beat.name, () => props.instrument.noteLines.length], () => { lens.value = undefined })
// Bars may have different pulses, so walk the written pulses in order instead of assuming a fixed bar.
const lensPulses = computed(() => {
	let note = 0
	return props.instrument.noteLines.flatMap((line, row) => line.map((group, g) => {
		const pulse = { row, g, note }
		note += group.length
		return pulse
	})).filter(({ row }) => !props.hidden.has(row))
})
const lensIndex = computed(() => lensPulses.value.findIndex(({ row, g }) => row === lens.value?.row && g === lens.value?.g))
watch(lensIndex, index => { if (index < 0) lens.value = undefined })
function moveLens(step: number) {
	if (!lens.value) return
	const next = lensPulses.value[lensIndex.value + step]
	if (!next) return
	lens.value = { row: next.row, g: next.g }
	scrollToNote(next.note)
}
function editLens(i: number, sub: number) {
	if (!lens.value || !lensGroup.value) return
	const {row, g} = lens.value
	if (divide.value) {
		target = [row,g,i]
		splitting.value = true
		return
	}
	const old = lensGroup.value[i]
	const next = paintMode.value ? pencil.value : ((Array.isArray(old) ? old[sub] : old) + 1) % sounds.value.length
	if (next === undefined) return
	updateInstrument(row,g,i,Array.isArray(old) ? old.map((v,j) => j === sub ? next : v) : next)
}

function intercept(event: MouseEvent, row: number, g: number) {
	if ((event.target as HTMLElement).closest('.link-badge')) return
	if (paintReady.value && event.detail) {
		event.stopPropagation()
		return
	}
	if (!props.reading && (props.overview || lens.value)) {
		event.stopPropagation()
		emit('activate')
		lens.value = {row,g}
		return
	}
	if (props.active && !props.reading && !divide.value) return
	event.stopPropagation()
	if (props.reading || !props.active || props.overview) {
		emit('activate', row, g)
		return
	}
	const group = event.currentTarget as HTMLElement
	const note = (event.target as HTMLElement).closest('.note')
	if (!note) return
	target = [row,g,Array.from(group.children).indexOf(note)]
	splitting.value = true
}

function split(count: number) {
	const [r,g,i] = target
	const old = props.instrument.noteLines[r][g][i]
	const notes = Array.isArray(old) ? old : [old]
	updateInstrument(r,g,i,count === 1 ? notes[0] : Array.from({length:count},(_,j)=>notes[j] ?? 0))
	splitting.value = divide.value = false
}

function record(instrument: Instrument) {
	// The section keeps the undo steps: a whole stroke is one.
	if (!stroke?.recorded) emit('checkpoint')
	if (stroke) {
		stroke.recorded = true
		stroke.draft = instrument
	} else {
		emit('update:instrument', instrument)
	}
}

function fillHands() {
	record({...props.instrument, sticking: {...alternateHands(props.instrument).sticking, ...props.instrument.sticking}})
}

const editing = defineModel<boolean>('editing', { default: false })
watch(editing, value => { if (value) lens.value = undefined })
const manual = ref(false)
function setManual(value: boolean) {
	if (value === manual.value) return
	manual.value = value
	selected.value = ''
	brush.value = undefined
}
watch(editing, () => {
	manual.value = false
	lens.value = undefined
	brush.value = undefined
	selected.value = ''
	divide.value = false
})
const selected = ref('')
// Hands are written on originals; copies follow them.
const hits = computed(() => props.active && editing.value ? hitKeys(props.instrument).filter(key => !links.value.has(Number(key.split(':')[0]))) : [])
const activeHit = computed(() => hits.value.includes(selected.value) ? selected.value : (!manual.value && hits.value.find(key => !props.instrument.sticking?.[key])) || hits.value[0] || '')

const brush = ref<StickingBrush>()
watch(() => [props.active, props.reading], () => {
	divide.value = false
	if (!props.active || props.reading) lens.value = undefined
	stroke = undefined
	pencil.value = undefined
	selected.value = ''
	brush.value = undefined
})

function paintHit(key: string) {
	if (manual.value) {
		if (brush.value) changeHand(brush.value === 'erase' ? undefined : brush.value, key)
		return
	}
	selected.value = key
	const index = notesRefs.value.findIndex(note => note.$el.querySelector('[data-hit="' + key + '"]'))
	if (index >= 0) nextTick(() => scrollToNote(index))
}

function changeHand(value?: Sticking, key = activeHit.value) {
	const current = stroke?.draft ?? props.instrument
	const [row, ...rest] = key.split(':')
	const source = links.value.get(Number(row))
	if (source !== undefined) key = [source, ...rest].join(':')
	if (!key || current.sticking?.[key] === value) return
	const instrument = { ...current, sticking: { ...current.sticking } }
	if (value) instrument.sticking[key] = value
	else delete instrument.sticking[key]
	if (!Object.keys(instrument.sticking).length) delete instrument.sticking
	record(instrument)
}

let askDelete = () => {
	showDeleteInstrumentModal.value = true
}

const showDialogNotes = ref(false)
const showDeleteInstrumentModal = ref(false)
const showVolumeModal = ref(false)
const notesRefs = useTemplateRefsList<InstanceType<typeof Note>>()
const emit = defineEmits(['update:instrument', 'remove', 'duplicate', 'activate', 'move', 'resize-row', 'checkpoint', 'undo', 'add-row', 'remove-row'])
function confirmDeleteInstrument() {
	showDeleteInstrumentModal.value = false
	emit('remove')
}

const links = computed(() => getLinks(props.instrument))
// The copies each original stands for, when some are not written.
const unwritten = computed(() => {
	const copies = new Map<number, number[]>()
	for (const [copy, source] of links.value) copies.set(source, [...copies.get(source) ?? [], copy])
	// Once one goes unwritten, the mark names every copy.
	for (const [source, rows] of copies) if (!rows.some(row => props.hidden.has(row))) copies.delete(source)
	return copies
})
const name = computed(() => props.instrument.alias || songStore.instruments[props.instrument.type].name)
function goToBar(row: number) {
	const before = props.instrument.noteLines.slice(0, row).flat().reduce((sum, group) => sum + group.length, 0)
	scrollToNote(before)
}

function unlink(rows?: number[]) {
	emit('checkpoint')
	emit('update:instrument', unlinkRows(props.instrument, rows))
}

function updateInstrument(r: number, g: number, i: number, note: number | number[]) {
	const old = stroke?.draft ?? props.instrument
	// Editing a copy edits its original; the section then rewrites every copy.
	r = links.value.get(r) ?? r
	// A longer copy has pulses its original lacks.
	if (old.noteLines[r][g]?.[i] === undefined) return
	if (JSON.stringify(old.noteLines[r][g][i]) === JSON.stringify(note)) return
	const noteLines = old.noteLines.slice()
	noteLines[r] = noteLines[r].slice()
	noteLines[r][g] = noteLines[r][g].slice()
	noteLines[r][g][i] = note
	record(pruneSticking({ ...old, noteLines }))
}

function onVolumeInput(value: number | number[] | undefined) {
	if (typeof value !== 'number') {
		return
	}

	emit('update:instrument', Object.assign(props.instrument, { vol: value }))
}

function toggleMute() {
	const nextVolume = props.instrument.vol === 0 ? 1 : 0
	emit('update:instrument', Object.assign(props.instrument, { vol: nextVolume }))
}

function resizeRow(row: number, event: Event) {
	const pulses = Number.parseInt((event.target as HTMLSelectElement).value, 10)
	if (!(pulses >= 1)) return
	emit('resize-row', row, pulses)
}

function resizeGroup(index: number, indexGroup: number, event: Event) {
	const target = event.target as HTMLInputElement
	const value = Number.parseInt(target.value, 10)
	if (Number.isNaN(value) || value <= 0) {
		return
	}

	const group = props.instrument.noteLines[index][indexGroup]
	const noteLines = props.instrument.noteLines.slice()
	noteLines[index] = noteLines[index].slice()
	noteLines[index][indexGroup] = Array.from({ length: value }, (_, i) => group[i] ?? 0)
	emit('checkpoint')
	emit('update:instrument', pruneSticking({ ...props.instrument, noteLines }))
}


function scrollToNote(noteIndex: number) {
	const note = notesRefs.value[noteIndex]?.$el as HTMLElement | undefined
	const area = note?.closest<HTMLElement>('.ensemble')
	if (!note || !area || !note.offsetHeight) return
	const rect = note.getBoundingClientRect()
	const box = area.getBoundingClientRect()
	const top = document.querySelector('[data-playback-toolbar]')?.getBoundingClientRect().bottom ?? 0
	const dock = area.closest('.section')?.querySelector('.writing-dock')?.getBoundingClientRect()
	const bottom = Math.min(window.innerHeight, dock?.height ? dock.top : Infinity, document.querySelector('[data-playback-nav]')?.getBoundingClientRect().top ?? Infinity)
	if (rect.top < top || rect.bottom > bottom) window.scrollBy({top:rect.top + rect.height/2 - (top+bottom)/2,behavior:'instant'})
	if (!props.horizontalView) return
	const label = area.querySelector('.voice-label')?.getBoundingClientRect().width || 0
	if (rect.left < box.left + label || rect.right > box.right) {
		area.scrollLeft += rect.left - box.left - label - box.width * .2
	}
}
defineExpose({ notesRefs, scrollToNote })
</script>

<template>
	<div
		class="instrument w-full"
		:class="{ 'md:grid md:w-max md:grid-cols-[600px_max-content] md:items-start md:gap-x-3': horizontalView && !syncNotesScroll }"
	>
		<div
			:class="[
				'mb-2 flex w-full items-center gap-2 md:gap-3',
				horizontalView
					? '-mt-2 min-h-11 flex-nowrap overflow-visible md:flex-nowrap md:!mb-0 md:w-[600px] md:bg-white md:px-3 md:py-2'
					: 'flex-nowrap'
			]"
			ref="controlsRowRef"
		>
			<div
				:class="horizontalView
					? 'relative z-30 flex h-50px w-32 shrink-0 items-center bg-white md:w-52 md:flex-none md:shrink-0'
					: 'min-w-0 flex-1 md:w-48 md:flex-none'"
				:style="aliasPinStyle"
				ref="aliasBoxRef"
			>
				<UInput
					class="my-auto w-full self-center text-base"
					:model-value="instrument.alias"
					@update:model-value="emit('update:instrument', Object.assign(instrument, { alias: $event }))"
					aria-label="Nombre del instrumento"
				/>
			</div>
			<UTooltip text="Añadir fila">
				<UButton
					class="h-8 px-1.5 md:h-9 md:px-2"
					icon="i-lucide-plus"
					variant="ghost"
					@click="addRow"
					aria-label="Añadir fila"
				/>
			</UTooltip>
			<UTooltip text="Quitar fila">
				<UButton
					class="h-8 px-1.5 md:h-9 md:px-2"
					icon="i-lucide-minus"
					variant="ghost"
					:disabled="instrument.noteLines.length <= 1"
					@click="removeRow"
					aria-label="Quitar fila"
				/>
			</UTooltip>
			<UButton
				:variant="editing ? 'solid' : 'soft'"
				:aria-pressed="editing"
				@click="editing = !editing; brush = undefined"
			>{{ editing ? 'Listo' : 'Digitación' }}</UButton>
			<UDropdownMenu
				:items="[
					{ label: 'Volumen', icon: 'i-lucide-volume-2', onSelect: () => showVolumeModal = true },
					{ label: 'Configurar notas', icon: 'i-lucide-sliders-horizontal', onSelect: () => showDialogNotes = true },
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
		<div class="min-w-0">
			<StickingEditor
				v-if="editing"
				class="mb-2"
				v-model:brush="brush"
				:hits="hits"
				:selected="activeHit"
				:value="instrument.sticking?.[activeHit]"
				@select="selected = $event"
				:can-invert="!!instrument.sticking"
				@change="changeHand"
				@alternate="brush = undefined; emit('update:instrument', alternateHands(instrument))"
				@invert="brush = undefined; emit('update:instrument', invertHands(instrument))"
			/>
			<div
				class="w-full gap-10px"
				ref="notesScrollContainerRef"
				@scroll.passive="onNotesScroll"
				:class="{ 'grid grid-cols-1': !horizontalView, 'relative z-20 flex flex-nowrap overflow-x-auto md:overflow-visible': horizontalView }"
			>
				<div
					v-for="(noteLine, indexRow) in instrument.noteLines"
					:key="indexRow"
					:class="[numOfGroupsClass, horizontalView ? 'flex shrink-0 flex-nowrap' : 'grid w-full grid-cols-1 justify-items-center']"
					:style="{ gap: `${songStore.noteSpacing}px` }"
				>
					<div
						v-for="(group, indexGroup) in noteLine"
						:key="indexGroup"
						class="stack flex shrink-0 justify-center"
						:class="{ 'line-start-group': indexGroup === 0 }"
						:style="{ width: `${beat.beatsPerBar * 49}px` }"
					>
						<Note
							v-for="(note, indexNote) in group"
							:key="indexNote"
							:ref="notesRefs.set"
							:note="note"
							:editing="editing"
							:sticking="instrument.sticking"
							:position="`${indexRow}:${indexGroup}:${indexNote}:`"
							:selected="brush ? undefined : activeHit"
							:painting="!!brush"
							@select="paintHit"
							:index="(0 / beat.beatsPerBar) * (beat.name === '6/8' ? 2 : 1)"
							:instrument-index="instrument.type"
							@update:note="updateInstrument(indexRow, indexGroup, indexNote, $event)"
						/>
					</div>
				</div>
			</div>
		</div>
		<UModal
			v-model:open="showDialogNotes"
			title="Cambio de compases"
			description="Ajusta los grupos de notas por línea."
		>
			<template #body>
				<UAlert
					color="error"
					variant="soft"
					title="Estos cambios son permanentes"
					description="No se pueden deshacer"
					class="mb-5"
				/>
				<div
					v-for="(noteLine, index) in instrument.noteLines"
					:key="index"
					class="mb-3"
				>
					<p class="mb-2">Linea {{ index + 1 }}</p>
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
import { type Beat, type Instrument } from '../stores/songStore'
import { computed, nextTick, onBeforeUnmount, onMounted, type CSSProperties, type PropType, ref, watch } from 'vue'
import { alternateHands, invertHands, hitKeys, pruneSticking, withMordente, type Sticking, type StickingBrush } from '../utils/sticking'
import Note from './NoteBox.vue'
import { useTemplateRefsList } from '@vueuse/core'
import { generateNewLine } from '../utils/lines'

const songStore = useSongStore()

const props = defineProps({
	instrument: {
		type: Object as PropType<Instrument>,
		required: true
	},
	beat: {
		type: Object as PropType<Beat>,
		required: true
	},
	horizontalView: {
		type: Boolean,
		required: true
	},
	syncNotesScroll: {
		type: Boolean,
		required: true
	}
})

const editing = ref(false)
const selected = ref('')
const hits = computed(() => editing.value ? hitKeys(props.instrument) : [])
const activeHit = computed(() => hits.value.includes(selected.value) ? selected.value : hits.value[0] ?? '')

const brush = ref<StickingBrush>()

function paintHit(key: string) {
	selected.value = key
	if (!brush.value) return
	if (brush.value === 'erase') return changeHand(undefined, key)
	const existing = props.instrument.sticking?.[key]
	changeHand(withMordente(brush.value, brush.value.length === 2 || existing?.length === 2), key)
}

function changeHand(value?: Sticking, key = activeHit.value) {
	if (!key || props.instrument.sticking?.[key] === value) return
	const instrument = { ...props.instrument, sticking: { ...props.instrument.sticking } }
	if (value) instrument.sticking[key] = value
	else delete instrument.sticking[key]
	if (!Object.keys(instrument.sticking).length) delete instrument.sticking
	emit('update:instrument', instrument)
}

let askDelete = () => {
	showDeleteInstrumentModal.value = true
}

	let showDialogNotes = ref(false)
	let showDeleteInstrumentModal = ref(false)
	let showVolumeModal = ref(false)
const notesRefs = useTemplateRefsList<InstanceType<typeof Note>>()
const notesScrollContainerRef = ref<HTMLElement | null>(null)
const controlsRowRef = ref<HTMLElement | null>(null)
const aliasBoxRef = ref<HTMLElement | null>(null)
	const emit = defineEmits(['update:instrument', 'remove', 'duplicate', 'notes-scroll'])
const syncingScroll = ref(false)
const aliasViewportOffset = ref(0)
const safeAreaInsetLeft = ref(0)
let aliasScrollTarget: HTMLElement | null = null
const ALIAS_LEFT_BLEED_PX = 12
const aliasLeftBleedPx = computed(() => Math.max(ALIAS_LEFT_BLEED_PX, safeAreaInsetLeft.value))
const hasSafeAreaInsetLeft = computed(() => safeAreaInsetLeft.value > 0)

const aliasPinStyle = computed<CSSProperties | undefined>(() => {
	if (!props.horizontalView) {
		return undefined
	}

	return {
		transform: `translateX(${aliasViewportOffset.value}px)`
	}
})

const controlsPinStyle = computed<CSSProperties | undefined>(() => {
	if (!props.horizontalView || !props.syncNotesScroll) {
		return undefined
	}

	return {
		transform: `translateX(${aliasViewportOffset.value}px)`
	}
})

function confirmDeleteInstrument() {
	showDeleteInstrumentModal.value = false
	emit('remove')
}

let addRow = () => {
	emit('update:instrument', { ...props.instrument, noteLines: [...props.instrument.noteLines, generateNewLine(props.beat.numOfGroups, props.beat.beatsPerBar)] })
}

let removeRow = () => {
	let temp = props.instrument.noteLines
	temp.pop()
	emit('update:instrument', pruneSticking({ ...props.instrument, noteLines: temp }))
}

let beatsPerRow = computed(() => props.beat.beatsPerBar * props.beat.numOfGroups)

const NUM_OF_GROUPS_CLASS: Record<number, string> = {
	2: 'custom-grid-cols-2',
	3: 'custom-grid-cols-3',
	4: 'custom-grid-cols-4',
}

const numOfGroupsClass = computed(() => NUM_OF_GROUPS_CLASS[props.beat.numOfGroups] || 'custom-grid-cols-4')

let getStartNote = (indexRow: number, indexGroup: number) => {
	return (indexRow - 1) * beatsPerRow.value + props.beat.beatsPerBar * indexGroup
}

function updateInstrument(indexRow: number, indexGroup: number, indexNote: number, newNote: number | number[]) {
	let temp = props.instrument.noteLines
	temp[indexRow][indexGroup][indexNote] = newNote
	emit('update:instrument', pruneSticking(props.instrument))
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

function resizeGroup(index: number, indexGroup: number, event: Event) {
	const target = event.target as HTMLInputElement
	const value = Number.parseInt(target.value, 10)
	if (Number.isNaN(value) || value <= 0) {
		return
	}

	const group = props.instrument.noteLines[index][indexGroup]
	if (value > group.length) {
		group.push(...new Array(value - group.length).fill(0))
	} else if (value < group.length) {
		group.splice(value, group.length - value)
	}

	emit('update:instrument', pruneSticking(props.instrument))
}

function onNotesScroll() {
	const scrollContainer = resolveNotesScrollContainer()
	if (!props.syncNotesScroll || syncingScroll.value || !scrollContainer) {
		return
	}

	emit('notes-scroll', scrollContainer.scrollLeft)
}

function setNotesScrollLeft(scrollLeft: number) {
	const scrollContainer = resolveNotesScrollContainer()
	if (!scrollContainer) {
		return
	}

	if (Math.abs(scrollContainer.scrollLeft - scrollLeft) < 1) {
		return
	}

	syncingScroll.value = true
	scrollContainer.scrollLeft = scrollLeft
	updateAliasViewportOffset()

	requestAnimationFrame(() => {
		syncingScroll.value = false
	})
}

function scrollToNote(noteIndex: number, syncFollowers = false, force = false) {
	const scrollContainer = resolveNotesScrollContainer()
	if (!scrollContainer || !notesScrollContainerRef.value) {
		return
	}

	const noteComponent = notesRefs.value[noteIndex] as { $el?: HTMLElement } | undefined
	const noteElement = noteComponent?.$el

	if (!noteElement) {
		return
	}

	const visibleLeft = scrollContainer.scrollLeft
	const visibleRight = scrollContainer.scrollLeft + scrollContainer.clientWidth
	const containerRect = scrollContainer.getBoundingClientRect()
	const noteRect = noteElement.getBoundingClientRect()
	const noteLeft = noteRect.left - containerRect.left + scrollContainer.scrollLeft
	const noteRight = noteLeft + noteElement.offsetWidth
	const padding = 24
	const leftOcclusion = getLeftOcclusionWidth()
	const leftSafeZone = padding + leftOcclusion
	let nextScrollLeft = visibleLeft

	if (force) {
		nextScrollLeft = Math.max(0, noteLeft - leftSafeZone)
	}

	if (!force) {
		if (noteLeft < visibleLeft + leftSafeZone) {
			nextScrollLeft = Math.max(0, noteLeft - leftSafeZone)
		} else if (noteRight > visibleRight - padding) {
			nextScrollLeft = Math.max(0, noteRight - scrollContainer.clientWidth + padding)
		}
	}

	const maxScrollLeft = Math.max(0, scrollContainer.scrollWidth - scrollContainer.clientWidth)
	nextScrollLeft = Math.min(nextScrollLeft, maxScrollLeft)

	if (Math.abs(scrollContainer.scrollLeft - nextScrollLeft) < 1) {
		return
	}

	syncingScroll.value = true
	scrollContainer.scrollLeft = nextScrollLeft
	updateAliasViewportOffset()

	if (syncFollowers && props.syncNotesScroll) {
		emit('notes-scroll', nextScrollLeft)
	}

	requestAnimationFrame(() => {
		syncingScroll.value = false
	})
}

function resolveNotesScrollContainer(): HTMLElement | null {
	if (!notesScrollContainerRef.value) {
		return null
	}

	const rowContainer = notesScrollContainerRef.value
	const desktopScrollRoot = rowContainer.closest('[data-notes-scroll-root]') as HTMLElement | null
	const rowScrollable = rowContainer.scrollWidth - rowContainer.clientWidth > 1
	const rootScrollable = !!desktopScrollRoot && desktopScrollRoot.scrollWidth - desktopScrollRoot.clientWidth > 1

	if (props.syncNotesScroll) {
		if (rowScrollable) {
			return rowContainer
		}

		if (rootScrollable && desktopScrollRoot) {
			return desktopScrollRoot
		}

		return rowContainer
	}

	return desktopScrollRoot ?? rowContainer
}

function handleAliasScroll() {
	if (aliasScrollTarget && !aliasScrollTarget.isConnected) {
		bindAliasScroll()
		return
	}

	updateAliasViewportOffset()
}

function unbindAliasScroll() {
	if (!aliasScrollTarget) {
		return
	}

	aliasScrollTarget.removeEventListener('scroll', handleAliasScroll)
	aliasScrollTarget = null
}

function bindAliasScroll() {
	unbindAliasScroll()
	aliasViewportOffset.value = 0

	if (!props.horizontalView) {
		return
	}

	nextTick(() => {
		const target = resolveNotesScrollContainer()
		if (!target) {
			return
		}

		aliasScrollTarget = target
		updateAliasViewportOffset()
		target.addEventListener('scroll', handleAliasScroll, { passive: true })
	})
}

function updateAliasViewportOffset() {
	if (!props.horizontalView || !controlsRowRef.value || !aliasBoxRef.value || !notesScrollContainerRef.value) {
		aliasViewportOffset.value = 0
		return
	}

	const aliasRect = aliasBoxRef.value.getBoundingClientRect()
	const naturalAliasLeft = aliasRect.left - aliasViewportOffset.value
	const naturalAliasRight = naturalAliasLeft + aliasRect.width
	const shouldPinToViewportLeft = naturalAliasLeft <= aliasLeftBleedPx.value

	const firstNoteElement = notesScrollContainerRef.value.querySelector('.note') as HTMLElement | null
	const willCollideWithNotes = firstNoteElement
		? firstNoteElement.getBoundingClientRect().left <= naturalAliasRight
		: false

	if (!shouldPinToViewportLeft && !willCollideWithNotes) {
		aliasViewportOffset.value = 0
		return
	}

	if (hasSafeAreaInsetLeft.value) {
		aliasViewportOffset.value = -(controlsRowRef.value.getBoundingClientRect().left - aliasLeftBleedPx.value)
		return
	}

	aliasViewportOffset.value = -(controlsRowRef.value.getBoundingClientRect().left + ALIAS_LEFT_BLEED_PX)
}

function updateSafeAreaInsets() {
	if (typeof document === 'undefined' || typeof window === 'undefined') {
		safeAreaInsetLeft.value = 0
		return
	}

	const probe = document.createElement('div')
	probe.style.position = 'fixed'
	probe.style.left = '0'
	probe.style.top = '0'
	probe.style.visibility = 'hidden'
	probe.style.pointerEvents = 'none'
	probe.style.paddingLeft = 'env(safe-area-inset-left)'
	document.body.appendChild(probe)

	const envInset = Number.parseFloat(window.getComputedStyle(probe).paddingLeft)
	const visualViewportInset = window.visualViewport?.offsetLeft ?? 0
	const normalizedEnvInset = Number.isFinite(envInset) ? envInset : 0
	safeAreaInsetLeft.value = Math.max(normalizedEnvInset, visualViewportInset)

	probe.remove()
}

function getLeftOcclusionWidth() {
	if (!props.horizontalView || !aliasBoxRef.value) {
		return 0
	}

	return aliasBoxRef.value.getBoundingClientRect().width
}

function handleWindowResize() {
	updateSafeAreaInsets()
	bindAliasScroll()
}

watch(() => [props.horizontalView, props.syncNotesScroll], bindAliasScroll, { immediate: true })

onMounted(() => {
	if (typeof window === 'undefined') {
		return
	}

	window.addEventListener('resize', handleWindowResize)
	window.addEventListener('orientationchange', handleWindowResize)
	nextTick(() => {
		updateSafeAreaInsets()
		bindAliasScroll()
		updateAliasViewportOffset()
	})
})

onBeforeUnmount(() => {
	unbindAliasScroll()
	if (typeof window !== 'undefined') {
		window.removeEventListener('resize', handleWindowResize)
		window.removeEventListener('orientationchange', handleWindowResize)
	}
})

defineExpose({
	notesRefs,
	setNotesScrollLeft,
	scrollToNote
})
</script>

<style>
.note:first-child {
	--at-apply: rounded-l-lg bg-gray-200;
}

.line-start-group .note:first-child {
	--at-apply: bg-gray-400;
}

.instrument.beat-6\/8 .note.show-note:nth-child(4) {
	--at-apply: bg-gray-100;
}

@media (min-width: 1238px) {
	.custom-grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.custom-grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.custom-grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

.note:last-child {
	--at-apply: rounded-r-lg;
}

.stack {
	--gap: -1px;
	display: flex;
	margin-bottom: calc(-1 * var(--gap));
	margin-left: calc(-1 * var(--gap));
}

.stack>* {
	margin-bottom: var(--gap);
	margin-left: var(--gap);
}
</style>

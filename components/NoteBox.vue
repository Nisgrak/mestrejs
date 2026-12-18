<template>
	<div
		class="note relative grid h-50px w-50px border-1 border-slate-500"
		:class="{
			'!border-red-600 z-2': actualNotePlaying === true,
			[`defaultSubnotes-${Array.isArray(note) && note.length}`]: Array.isArray(note),
			'unique-note': !Array.isArray(note),
			'multi-note': Array.isArray(note),
			'show-note': songStore.showNote,
			'with-hands': editing || sticking
		}"
		@contextmenu="changeNoteType"
		@touchstart="handleTouchStart"
		@touchend="handleTouchEnd"
		@touchcancel="handleTouchEnd"
		@touchmove="handleTouchMove"
	>
		<component
			v-for="(hit, sub) in Array.isArray(note) ? note : [note]"
			:is="editing && hit ? 'button' : 'div'"
			:key="sub"
			class="hit-content"
			:class="[
				Array.isArray(note) && `note${sub}`,
				{
					'selected-hit': editing && selected === position + sub,
					'!border-red-600': actualNotePlaying === sub,
					'paintable': painting && hit
				}
			]"
			:data-hand="editing && hit ? sticking?.[position + sub]?.slice(-1) : undefined"
			:aria-label="editing && hit ? 'Golpe · ' + (sticking?.[position + sub] || 'Sin asignar') : undefined"
			@click="Array.isArray(note) ? handleSubNoteClick(sub) : handleMainNoteClick()"
			@mousedown="paint($event, hit, sub)"
			@mouseenter="paint($event, hit, sub)"
		>
			<UIcon
				v-if="getIconName(instrumentIndex, hit)"
				:name="getIconName(instrumentIndex, hit)!"
				:class="Array.isArray(note) ? 'h-4 w-4' : 'h-8 w-8'"
			/>
			<b v-if="hit && (editing || sticking)">{{ sticking?.[position + sub] || '·' }}</b>
		</component>
	</div>
</template>

<script setup lang="ts">
import type { Sticking } from '../utils/sticking'
import { computed, onBeforeUnmount, type PropType, ref } from 'vue';


const props = defineProps({
	editing: Boolean,
	painting: Boolean,
	sticking: Object as PropType<Record<string, Sticking>>,
	position: { type: String, required: true },
	selected: String,
	note: {
		type: [Number, Array] as PropType<number | number[]>,
		required: true
	},
	instrumentIndex: {
		type: Number,
		required: true
	},
	index: {
		type: Number,
		required: true
	}
})

let numberOfNote = computed(() => {
	return `'${props.index + 1}'`
})

let numberOfNote2 = computed(() => {
	return `'${props.index + 2}'`
})

let incrementNote = (note: number) => {
	if (songStore.instruments[props.instrumentIndex].possibleNotes[note + 1] === undefined) {
		return 0
	} else {
		return note + 1;
	}
}

let songStore = useSongStore()

let getIconName = (index: number, note: number) => {
	return songStore.instruments[index].possibleNotes[note].icon || null
}

let actualNotePlaying = ref<boolean | null | number>(null)
let colorTimeout: ReturnType<typeof setTimeout> | null = null

function clearColorTimeout() {
	if (colorTimeout) {
		clearTimeout(colorTimeout)
		colorTimeout = null
	}
}

function setPlayingState(note: boolean | null | number = null) {
	clearColorTimeout()
	actualNotePlaying.value = note
}

let changeColor = (lightTime: number, note?: number) => {
	setPlayingState(note ?? true);

	colorTimeout = setTimeout(() => {
		actualNotePlaying.value = null;
		colorTimeout = null;
	}, lightTime);

}

let emit = defineEmits(['update:note', 'select'])

const LONG_PRESS_MS = 450
let longPressTimeout: ReturnType<typeof setTimeout> | null = null
let longPressTriggered = ref(false)

let clearLongPressTimeout = () => {
	if (longPressTimeout) {
		clearTimeout(longPressTimeout)
		longPressTimeout = null
	}
}

function paint(event: MouseEvent, hit: number, sub: number) {
	if (props.painting && hit && event.buttons === 1) emit('select', props.position + sub)
}

let handleMainNoteClick = () => {
	if (props.editing) {
		if (props.note) emit('select', props.position + 0)
		return
	}
	if (longPressTriggered.value) {
		longPressTriggered.value = false
		return
	}

	if (!Array.isArray(props.note)) {
		emit('update:note', incrementNote(props.note))
	}
}

let handleSubNoteClick = (index: number) => {
	if (props.editing) {
		if (Array.isArray(props.note) && props.note[index]) emit('select', props.position + index)
		return
	}
	if (longPressTriggered.value) {
		longPressTriggered.value = false
		return
	}

	emit('update:note', changeNoteIndex(index))
}

let changeNoteType = (self?: Event) => {
	self?.preventDefault();
	if (props.editing) return

	if (Array.isArray(props.note)) {
		if (props.note.length < 4) {

			emit('update:note', [...props.note, 0])
		} else {
			emit('update:note', 0)

		}
	} else {
		emit('update:note', [props.note, 0])
	}
}

let handleTouchStart = () => {
	longPressTriggered.value = false
	if (props.editing) return
	clearLongPressTimeout()

	longPressTimeout = setTimeout(() => {
		longPressTriggered.value = true
		changeNoteType()
	}, LONG_PRESS_MS)
}

let handleTouchEnd = (event: TouchEvent) => {
	clearLongPressTimeout()

	if (longPressTriggered.value) {
		event.preventDefault()
	}
}

let handleTouchMove = () => {
	clearLongPressTimeout()
}

onBeforeUnmount(() => {
	clearColorTimeout()
	clearLongPressTimeout()
})


let changeNoteIndex = (index: number) => {
	if (!Array.isArray(props.note)) {
		return props.note;
	}
	let temp = [...props.note];


	temp[index] = incrementNote(temp[index])
	return temp
}

defineExpose({
	changeColor,
	setPlayingState
})
</script>

<style>
.defaultSubnotes-2 {
	grid-template-areas:
		"note0 note1"
		"note0 note1";
	grid-template-columns: repeat(2, minmax(0, 1fr));
	grid-template-rows: repeat(2, minmax(0, 1fr));
}

.defaultSubnotes-3 {
	grid-template-areas:
		"note0 note1"
		"note0 note2";
	grid-template-columns: repeat(2, minmax(0, 1fr));
	grid-template-rows: repeat(2, minmax(0, 1fr));
}

.defaultSubnotes-4 {
	grid-template-areas:
		"note0 note1"
		"note2 note3";
	grid-template-columns: repeat(2, minmax(0, 1fr));
	grid-template-rows: repeat(2, minmax(0, 1fr));
}

.note0 {
	grid-area: note0;
}

.defaultSubnotes-2 .note0,
.defaultSubnotes-3 .note0,
.defaultSubnotes-4 .note0 {
	border-right-width: 1px;
	border-right-color: rgb(163 163 163);
}

.defaultSubnotes-4 .note0 {
	border-bottom-width: 1px;
	border-bottom-color: rgb(163 163 163);
}

.note1 {
	grid-area: note1;
}

.defaultSubnotes-3 .note1,
.defaultSubnotes-4 .note1 {
	border-bottom-width: 1px;
	border-bottom-color: rgb(163 163 163);
}

.note2 {
	grid-area: note2;
}

.defaultSubnotes-4 .note2 {
	border-right-width: 1px;
	border-right-color: rgb(163 163 163);
}

.line-start-group .note:first-child.defaultSubnotes-2 .note0,
.line-start-group .note:first-child.defaultSubnotes-3 .note0,
.line-start-group .note:first-child.defaultSubnotes-4 .note0,
.line-start-group .note:first-child.defaultSubnotes-4 .note2 {
	border-right-color: rgb(255 255 255 / 0.75);
}

.line-start-group .note:first-child.defaultSubnotes-4 .note0,
.line-start-group .note:first-child.defaultSubnotes-3 .note1,
.line-start-group .note:first-child.defaultSubnotes-4 .note1 {
	border-bottom-color: rgb(255 255 255 / 0.75);
}

.note3 {
	grid-area: note3;
}

.note.show-note::before {
	font-weight: 700;
	position: absolute;
	right: 4px;
	color: hsl(0, 0%, 0%, 20%);
}

.instrument.beat-4\/4 .note.show-note:nth-child(1):before {
	content: var(--numberOfNote, "1");
}

.instrument.beat-4\/4 .note.show-note:nth-child(2):before {
	content: "E";
}

.instrument.beat-4\/4 .note.show-note:nth-child(3):before {
	content: "Y";
}

.instrument.beat-4\/4 .note.show-note:nth-child(4):before {
	content: "A";
}


.instrument.beat-6\/8 .note.show-note:nth-child(1):before {
	content: var(--numberOfNote, "1");
}

.instrument.beat-6\/8 .note.show-note:nth-child(2):before {
	content: "E";
}

.instrument.beat-6\/8 .note.show-note:nth-child(3):before {
	content: "Y";
}

.instrument.beat-6\/8 .note.show-note:nth-child(4):before {
	content: var(--numberOfNote2, "1");
}

.instrument.beat-6\/8 .note.show-note:nth-child(5):before {
	content: "E";
}

.instrument.beat-6\/8 .note.show-note:nth-child(6):before {
	content: "Y";
}
</style>

<style>
.note.show-note {
	--numberOfNote: v-bind(numberOfNote);
}

.note.show-note {
	--numberOfNote2: v-bind(numberOfNote2);
}

.note,
.note * {
	-webkit-user-select: none;
	user-select: none;
}
</style>

<style scoped>
.note.with-hands { height: 74px }
.hit-content { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; width: 100% }
.hit-content b { font-size: 14px; line-height: 16px }
.multi-note b { font-size: 11px; line-height: 13px }
.hit-content.paintable { cursor: crosshair }
.hit-content.paintable:hover { box-shadow: inset 0 0 0 2px #f97316 }
.hit-content[data-hand="D"] { background: #dbeafe; color: #1e40af }
.hit-content[data-hand="I"] { background: #ede9fe; color: #5b21b6 }
.hit-content:focus-visible { outline: 2px solid #111827; outline-offset: -3px }
.hit-content.selected-hit { background: #fff7ed; color: #9a3412; box-shadow: inset 0 0 0 2px #f97316; border-radius: 4px }
</style>

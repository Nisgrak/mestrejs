<script setup lang="ts">
import { withMordente, type Sticking, type StickingBrush } from '@/utils/sticking'

const props = defineProps<{ hits: string[], selected: string, canInvert: boolean, value?: Sticking }>()
const emit = defineEmits<{ select: [key: string], change: [value?: Sticking], alternate: [], invert: [] }>()
const index = computed(() => props.hits.indexOf(props.selected))
const brush = defineModel<StickingBrush>('brush')
const hand = computed(() => brush.value === 'erase' ? undefined : brush.value ?? props.value)
const flam = computed(() => hand.value?.length === 2)

function chooseHand(side: 'D' | 'I') {
	if (brush.value?.endsWith(side)) {
		brush.value = undefined
		return
	}
	brush.value = withMordente(side, !!brush.value && flam.value)
}

function toggleMordente() {
	if (!hand.value) return
	const next = withMordente(hand.value, !flam.value)
	if (brush.value) brush.value = next
	else emit('change', next)
}
</script>

<template>
	<div class="sticking-editor">
		<template v-if="hits.length">
			<button class="right-hand" :aria-pressed="!!hand?.endsWith('D')" @click="chooseHand('D')">D · Derecha</button>
			<button class="left-hand" :aria-pressed="!!hand?.endsWith('I')" @click="chooseHand('I')">I · Izquierda</button>
			<button :aria-pressed="flam" :disabled="!hand" @click="toggleMordente">Mordente (flam)</button>
			<button :aria-pressed="brush === 'erase'" @click="brush = brush === 'erase' ? undefined : 'erase'">Borrador</button>
			<button :aria-pressed="!brush" @click="brush = undefined">Seleccionar</button>
			<div v-if="!brush" class="flex items-center gap-1">
				<button aria-label="Golpe anterior" :disabled="index <= 0" @click="emit('select', hits[index - 1])">‹</button>
				<span>Golpe {{ index + 1 }} de {{ hits.length }}</span>
				<button aria-label="Siguiente golpe" :disabled="index >= hits.length - 1" @click="emit('select', hits[index + 1])">›</button>
			</div>
			<small role="status">
				<template v-if="brush === 'erase'">Toca los golpes para quitar su digitación.</template>
				<template v-else-if="brush">Pintando {{ brush }} · Toca los golpes o arrastra el ratón.</template>
				<template v-else>Elige D o I para pintar varios golpes. Selecciona un golpe para revisar su digitación.</template>
			</small>
			<div class="batch-actions">
				<span>Todo el instrumento</span>
				<button title="Reasignar las manos desde el primer golpe conservando los mordentes" @click="emit('alternate')">Alternar D–I</button>
				<button :disabled="!canInvert" @click="emit('invert')">Invertir manos</button>
			</div>
		</template>
		<span v-else>Pulsa Listo y añade un golpe para asignarle una mano.</span>
	</div>
</template>

<style scoped>
.sticking-editor {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	padding: 8px;
	background: #fafafa;
	border: 1px solid #e4e4e7;
	border-radius: 10px;
	color: #27272a;
	font-size: 13px;
}
.batch-actions {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	width: 100%;
	gap: 6px;
	padding-top: 6px;
	border-top: 1px solid #e4e4e7;
}
button {
	background: white;
	border: 1px solid #d4d4d8;
	border-radius: 7px;
	min-height: 38px;
	padding: 0 10px;
	font-weight: 600;
	cursor: pointer;
}
button:disabled { opacity: .48; cursor: default }
button[aria-pressed=true] { background: #fff7ed; border-color: #f97316; color: #9a3412 }
button.right-hand[aria-pressed=true] { background: #1d4ed8; border-color: #1d4ed8; color: white }
button.left-hand[aria-pressed=true] { background: #6d28d9; border-color: #6d28d9; color: white }
small { width: 100%; font-size: 12px; color: #52525b }
</style>

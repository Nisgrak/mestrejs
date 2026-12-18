<script setup lang="ts">
import type { Sticking } from '@/utils/sticking'

const props = defineProps<{ hits: string[], selected: string, canInvert: boolean, value?: Sticking }>()
const emit = defineEmits<{ select: [key: string], change: [value?: Sticking], alternate: [], invert: [] }>()
const index = computed(() => props.hits.indexOf(props.selected))
const flam = computed(() => props.value?.length === 2)

function setHand(hand: 'D' | 'I', withFlam = flam.value) {
	emit('change', withFlam ? (hand === 'D' ? 'iD' : 'dI') : hand)
}
</script>

<template>
	<div class="sticking-editor">
		<template v-if="hits.length">
			<div class="flex items-center gap-1">
				<button aria-label="Golpe anterior" :disabled="index <= 0" @click="emit('select', hits[index - 1])">‹</button>
				<span>Golpe {{ index + 1 }} de {{ hits.length }}</span>
				<button aria-label="Siguiente golpe" :disabled="index >= hits.length - 1" @click="emit('select', hits[index + 1])">›</button>
			</div>
			<button :aria-pressed="!!value?.endsWith('D')" @click="setHand('D')">D · Derecha</button>
			<button :aria-pressed="!!value?.endsWith('I')" @click="setHand('I')">I · Izquierda</button>
			<button :aria-pressed="flam" :disabled="!value" @click="setHand(value?.endsWith('D') ? 'D' : 'I', !flam)">Mordente (flam)</button>
			<button :disabled="!value" @click="emit('change')">Sin asignar</button>
			<small>{{ flam ? (value === 'iD' ? 'iD · Izquierda suave antes de la derecha' : 'dI · Derecha suave antes de la izquierda') : 'Selecciona un golpe y elige la mano principal.' }}</small>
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
small { font-size: 12px; color: #52525b }
</style>

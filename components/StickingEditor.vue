<script setup lang="ts">
import { withMordente, type StickingBrush } from '@/utils/sticking'

defineProps<{ hasHits: boolean, hasPending: boolean, canInvert: boolean }>()
const emit = defineEmits<{ fill: [], alternate: [first: 'D' | 'I'], invert: [] }>()
const brush = defineModel<StickingBrush>('brush')
const hand = computed(() => brush.value === 'erase' ? undefined : brush.value)
const flam = computed(() => hand.value?.length === 2)

function chooseHand(side: 'D' | 'I') {
	brush.value = withMordente(side, flam.value)
}

function toggleMordente() {
	if (hand.value) brush.value = withMordente(hand.value, !flam.value)
}
</script>

<template>
	<div class="sticking-editor" role="group" aria-label="Pincel de digitación">
		<template v-if="hasHits">
			<button class="side left-hand" :aria-label="flam ? 'dI · Izquierda con flam' : 'I · Izquierda'" :aria-pressed="!!hand?.endsWith('I')" @click="chooseHand('I')"><sup v-if="flam">d</sup>I</button>
			<button class="side right-hand" :aria-label="flam ? 'iD · Derecha con flam' : 'D · Derecha'" :aria-pressed="!!hand?.endsWith('D')" @click="chooseHand('D')"><sup v-if="flam">i</sup>D</button>
			<FlamButton :active="flam" :disabled="!hand" @click="toggleMordente" />
			<button v-help="{ title: 'Borrador', text: 'Con el borrador activo, toca o arrastra sobre los golpes para quitarles la mano.' }" :aria-pressed="brush === 'erase'" aria-label="Borrador" title="Borrador" @click="brush = 'erase'">
				<UIcon name="i-lucide-eraser" />
			</button>
			<HandActions :has-pending="hasPending" :can-invert="canInvert"
				@fill="emit('fill')" @alternate="emit('alternate', $event)" @invert="emit('invert')" />
		</template>
		<span v-else>Este corte aún no tiene golpes. Escríbelos en Golpes para asignarles mano.</span>
	</div>
</template>

<style scoped>
.sticking-editor { display:flex; flex:1; min-width:0; align-items:center; gap:5px; color:#27272a }
button, :deep(.hand-actions) {
	display:inline-flex; align-items:center; justify-content:center; gap:5px;
	min-width:42px; min-height:42px; padding:0 7px; border-radius:7px;
	background:#f4f4f5; font-size:13px; font-weight:600; cursor:pointer;
}
button :deep(.iconify) { font-size:18px }
button:disabled { opacity:var(--mestre-disabled); cursor:default }
button[aria-pressed=true] { color:#903807; background:#ffeddc; box-shadow:inset 0 0 0 1px var(--ui-primary) }
.side { flex:1; max-width:160px; min-height:48px; font-size:20px; font-weight:700; gap:0 }
.side[aria-pressed=true] { color:white; box-shadow:none }
.left-hand { background:#fce7f3; color:#be185d }
.right-hand { background:#dbeafe; color:#1e40af }
.left-hand[aria-pressed=true] { background:#be185d }
.right-hand[aria-pressed=true] { background:#1d4ed8 }
@media (max-width:360px) {
	.sticking-editor { gap:3px }
	.sticking-editor button { min-width:40px; padding-inline:4px }
}
</style>

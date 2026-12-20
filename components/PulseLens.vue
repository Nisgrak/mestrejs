<script setup lang="ts">
import type { Note, PossibleInstrumentNote } from '@/stores/songStore'
const props = defineProps<{
	group: Note[]
	row: number
	pulse: number
	first: boolean
	last: boolean
	sounds: PossibleInstrumentNote[]
	dividing: boolean
}>()
const emit = defineEmits<{ move: [direction: -1 | 1], close: [], edit: [i: number, sub: number] }>()
const cells = computed(() => props.group.flatMap((note, i) =>
	(Array.isArray(note) ? note : [note]).map((hit, sub) => ({ hit, i, sub }))
))
</script>

<template>
	<div class="pulse-lens" role="group" aria-label="Lupa de pulso">
		<div class="lens-head">
			<button :disabled="first" aria-label="Pulso anterior" @click="emit('move', -1)"><UIcon name="i-lucide-chevron-left" /></button>
			<strong>Compás {{ row + 1 }} · Pulso {{ pulse + 1 }}</strong>
			<button :disabled="last" aria-label="Pulso siguiente" @click="emit('move', 1)"><UIcon name="i-lucide-chevron-right" /></button>
			<button aria-label="Cerrar lupa" @click="emit('close')"><UIcon name="i-lucide-x" /></button>
		</div>
		<div class="lens-cells">
			<button v-for="{hit, i, sub} in cells" :key="i + '-' + sub" :class="{ split: sub }"
				:aria-label="(dividing ? 'Dividir' : 'Editar') + ' posición ' + (i + 1) + ', parte ' + (sub + 1)"
				@click="emit('edit', i, sub)">
				<ManoteoIcon v-if="sounds[hit]?.contact" :contact="sounds[hit].contact" :title="sounds[hit].manoteo" />
				<template v-else>{{ sounds[hit]?.printSymbol || '·' }}</template>
			</button>
		</div>
	</div>
</template>

<style scoped>
.pulse-lens,.lens-head,.lens-cells { display:flex; align-items:center; gap:5px }
.pulse-lens { justify-content:center; margin-bottom:5px; flex-wrap:wrap }
button { display:inline-flex; align-items:center; justify-content:center; background:#f4f4f5; border-radius:6px; cursor:pointer; font-size:19px; min-width:40px; min-height:40px }
button:disabled { opacity:var(--mestre-disabled) }
strong { font-size:13px }
.lens-cells { flex:1; max-width:540px; min-width:0; overflow-x:auto }
.lens-cells button { flex:1 0 44px; height:48px; color:#7c2d12; background:#fff3ea; border:1px solid var(--ui-primary); font-weight:650 }
.lens-cells button.split { margin-left:-5px; border-left-style:dashed; border-radius:0 6px 6px 0 }
@media(max-width:600px) { .lens-cells { flex-basis:100% } }
</style>

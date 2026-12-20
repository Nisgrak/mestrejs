<script setup lang="ts">
import type { Instrument } from '@/stores/songStore'

defineProps<{ instruments: Instrument[] }>()
const solo = defineModel<string>('solo')
const emit = defineEmits<{ change: [index: number, instrument: Instrument] }>()
const levels = new Map<string, number>()

function isolate(index: number, track: Instrument) {
	if (solo.value === track.id) {
		solo.value = ''
		return
	}
	if (!track.vol) mute(index, track)
	solo.value = track.id
}

function mute(index: number, track: Instrument) {
	if (solo.value === track.id) solo.value = ''
	if (track.vol) levels.set(track.id, track.vol)
	emit('change', index, { ...track, vol: track.vol ? 0 : levels.get(track.id) ?? 1 })
}
</script>

<template>
	<aside class="section-mixer">
		<h3 class="font-semibold">Mezcla</h3>
		<small v-if="instruments.length > 1">M silencia · S aísla</small>
		<div v-for="(track, index) in instruments" :key="track.id" :class="{ isolated: solo === track.id, quiet: solo && solo !== track.id }" class="channel">
			<div class="flex items-center gap-1">
				<span class="flex-1 truncate" :title="track.alias">{{ track.alias }}</span>
				<button title="Silenciar" :aria-label="'Silenciar ' + track.alias" :aria-pressed="!track.vol" @click="mute(index, track)">M</button>
				<button v-if="instruments.length > 1" title="Escuchar solo este instrumento" :aria-label="'Solo ' + track.alias" :aria-pressed="solo === track.id" @click="isolate(index, track)">S</button>
			</div>
			<input class="w-full accent-orange-600" type="range" min="0" max="1" step="0.01"
				:aria-label="'Volumen de ' + track.alias" :value="track.vol"
				@input="emit('change', index, { ...track, vol: ($event.target as HTMLInputElement).valueAsNumber })">
		</div>
	</aside>
</template>

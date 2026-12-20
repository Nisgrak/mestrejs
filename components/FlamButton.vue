<script setup lang="ts">
defineProps<{ active: boolean, disabled?: boolean }>()
</script>

<template>
	<button v-help="{ title: 'Flam', text: 'Añade un golpe de adorno con la otra mano justo antes del principal: iD si toca la derecha, dI si toca la izquierda.' }" type="button" class="flam-button" :aria-pressed="active" :disabled="disabled" title="Flam">
		<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<circle cx="5" cy="12" r="2.5" />
			<circle cx="16" cy="12" r="5" />
		</svg>
		Flam
	</button>
</template>

<style scoped>
button.flam-button {
	display:inline-flex; align-items:center; justify-content:center; gap:4px;
	min-height:42px; padding:0 9px; border-radius:7px; cursor:pointer;
	font-size:13px; font-weight:600; background:white; border:1px solid #d4d4d8; color:#44403c;
}
button.flam-button[aria-pressed=true] {
	background:#ffebda; border-color:var(--ui-primary); color:#8d340b;
}
</style>

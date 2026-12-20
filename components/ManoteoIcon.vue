<script setup lang="ts">
defineProps<{ contact: 'heel' | 'fingers' }>()
</script>

<template>
	<span class="manoteo-symbol" :data-contact="contact" aria-hidden="true">
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
			<path d="M2 22h20" stroke-width="1.5" />
			<path d="M2 9l5 2 11-2q4-.6 4 2l-11 5q-3 1-5-1l-4-2" stroke-width="1.8"
				:transform="contact === 'heel' ? 'rotate(-16 9 16) translate(0 1)' : 'rotate(27 8 13)'" />
			<path :d="contact === 'heel' ? 'M6 20h5' : 'M17 20h4'" stroke-width="2.6" />
		</svg>
	</span>
</template>

<style scoped>
.manoteo-symbol { display:inline-flex; width:1em; height:1em; vertical-align:middle }
svg { width:100%; height:100% }
</style>

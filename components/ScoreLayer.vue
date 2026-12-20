<script setup lang="ts">
const editing = defineModel<boolean>({ required: true })
</script>

<template>
	<div class="score-layer" role="group" aria-label="Qué editar">
		<button :aria-pressed="!editing" @click="editing = false">Golpes</button>
		<button :aria-pressed="editing" @click="editing = true">Digitación</button>
	</div>
</template>

<style scoped>
@media (max-width: 760px) {
	.score-layer button { padding:0 8px; min-height:40px }
}
@media (max-width: 370px) {
	.score-layer button { font-size:12px; padding:0 5px }
}
</style>

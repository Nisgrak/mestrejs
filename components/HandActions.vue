<script setup lang="ts">
defineProps<{ hasPending: boolean, canInvert: boolean }>()
const emit = defineEmits<{ fill: [], alternate: [first: 'D' | 'I'], invert: [] }>()
</script>

<template>
	<UDropdownMenu :items="[
		{ type: 'label', label: 'Todo el instrumento' },
		{ label: 'Completar las que faltan alternando', disabled: !hasPending, onSelect: () => emit('fill') },
		{ label: 'Generar D–I–D–I…', onSelect: () => emit('alternate', 'D') },
		{ label: 'Generar I–D–I–D…', onSelect: () => emit('alternate', 'I') },
		{ label: 'Intercambiar izquierda y derecha', disabled: !canInvert, onSelect: () => emit('invert') }
	]">
		<button class="hand-actions" aria-label="Acciones para todo el instrumento" title="Generar o completar la digitación de todo el instrumento">
			<UIcon name="i-lucide-wand-sparkles" />
		</button>
	</UDropdownMenu>
</template>

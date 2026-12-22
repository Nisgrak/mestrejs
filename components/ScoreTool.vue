<script setup lang="ts">
defineProps<{ label: string, help: string, pressed: boolean }>()
const emit = defineEmits<{ activate: [] }>()
</script>

<template>
	<UTooltip :text="help" :content="{ side: 'top' }" disable-hoverable-content
		:ui="{ content: 'score-help h-auto max-w-60 py-2', text: 'whitespace-normal' }">
		<button v-help="{ title: label, text: help }" type="button" class="score-tool" :aria-pressed="pressed"
			@click="emit('activate')">{{ label }}</button>
	</UTooltip>
</template>

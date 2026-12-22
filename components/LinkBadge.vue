<template>
	<UPopover :content="{ side: 'bottom', align: 'start' }">
		<button v-bind="$attrs" type="button" class="link-badge" :aria-label="`${name}: como el ${source + 1}`">como el {{ source + 1 }}</button>
		<template #content>
			<div class="repeat-pop">
				<p>{{ name }}: igual que el compás {{ source + 1 }}</p>
				<p class="link-hint">Si cambias un golpe aquí, cambia en todos los compases iguales.</p>
				<UButton block variant="ghost" color="neutral" class="justify-start text-left" icon="i-lucide-arrow-up" @click="emit('go', source)">Ir al compás {{ source + 1 }}</UButton>
				<UButton v-if="!reading" block variant="ghost" color="neutral" class="justify-start text-left" icon="i-lucide-unlink" @click="emit('unlink', [row])">Hacer independiente</UButton>
				<UButton v-if="!reading" block variant="ghost" color="neutral" class="justify-start text-left" icon="i-lucide-unlink-2" @click="emit('unlink')">Hacer independientes todos</UButton>
			</div>
		</template>
	</UPopover>
</template>

<script setup lang="ts">
// Marks a bar that copies another one of the same instrument, and opens the actions on the link.
defineOptions({ inheritAttrs: false })
defineProps<{ name: string, row: number, source: number, reading?: boolean }>()
const emit = defineEmits<{ go: [row: number], unlink: [rows?: number[]] }>()
</script>

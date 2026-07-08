<script setup lang="ts">
import type { DraftSyncStatus } from '@/composables/useOfflineDrafts'

const props = defineProps<{
	status: DraftSyncStatus
}>()

const indicator = computed(() => {
	if (props.status === 'pending-sync') {
		return {
			icon: 'i-lucide-cloud-upload',
			label: 'Pendiente',
			class: 'text-warning',
			tooltip: 'Pendiente de sincronizar: se enviará al recuperar la conexión'
		}
	}

	if (props.status === 'offline') {
		return {
			icon: 'i-lucide-cloud-off',
			label: 'Sin conexión',
			class: 'text-gray-500',
			tooltip: 'Sin conexión: borrador guardado en este dispositivo'
		}
	}

	return null
})
</script>

<template>
	<UTooltip v-if="indicator" :text="indicator.tooltip">
		<span
			class="inline-flex shrink-0 items-center gap-1.5 px-1 text-xs font-medium"
			:class="indicator.class"
		>
			<UIcon :name="indicator.icon" class="size-4 shrink-0" />
			<span class="hidden sm:inline">{{ indicator.label }}</span>
		</span>
	</UTooltip>
</template>

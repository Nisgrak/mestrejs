<script setup lang="ts">
defineProps<{ mobile?: boolean, portraitEditor?: boolean }>()
const showNav = defineModel<boolean>('showNav', { default: true })
const showHands = defineModel<boolean>('showHands', { required: true })
const song = useSongStore()
</script>

<template>
	<UPopover>
		<UButton v-help="{ title: 'Vista', text: 'Elige qué se muestra en la partitura: conteo, digitación y navegación.' }" aria-label="Vista" icon="i-lucide-eye" variant="ghost" color="neutral" class="shrink-0">
			<span v-if="!mobile">Vista</span>
		</UButton>
		<template #content>
			<div class="view-menu grid min-w-52 gap-1 p-3">
				<strong class="px-1 text-sm">Vista</strong>
				<USwitch v-model="song.showNote" class="items-center min-h-11 px-1" label="Mostrar conteo" />
				<USwitch v-model="showHands" class="items-center min-h-11 px-1" label="Mostrar digitación" />
				<USwitch v-if="portraitEditor" v-model="showNav" class="items-center min-h-11 px-1" label="Mostrar navegación" />
				<USwitch v-if="!mobile" v-model="song.horizontalView" class="items-center min-h-11 px-1" label="Vista horizontal" />
			</div>
		</template>
	</UPopover>
</template>

<style scoped>
/* Nuxt UI mide el recorrido del pulgar contando ambos bordes de 2 px. */
.view-menu :deep([role="switch"]) { border:2px solid transparent }
</style>

<script setup lang="ts">
defineProps<{ mobile?: boolean, portraitEditor?: boolean, colorNote?: string }>()
const showNav = defineModel<boolean>('showNav', { default: true })
const showHands = defineModel<boolean>('showHands', { required: true })
const song = useSongStore()
const colorOptions = [
	{ value: 'none', label: 'Nada' },
	{ value: 'hands', label: 'Manos' },
	{ value: 'hits', label: 'Golpes' }
] as const
const colorHelp = {
	title: 'Colorear al leer',
	text: 'Manos pinta la derecha en azul y la izquierda en rosa. Golpes da un color a cada tipo de golpe, también en la paleta del pincel, y deja en negro el más habitual.'
}
const copiesHelp = {
	title: 'Mostrar compases repetidos',
	text: 'Cuando un instrumento repite un compás suyo, se escribe solo la primera vez y se indica en cuáles sigue igual. Actívalo para verlos todos. En la vista horizontal se ven siempre.'
}
const printHelp = {
	title: 'Repetidos también en el PDF',
	text: 'Desactivado, los compases que un instrumento repite seguidos se imprimen una vez, entre signos de repetición y con las veces que suenan. Actívalo para imprimirlos todos.'
}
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
				<USwitch v-model="song.showCopies" v-help="copiesHelp" class="items-center min-h-11 px-1" label="Mostrar compases repetidos" />
				<USwitch v-model="song.printCopies" v-help="printHelp" class="items-center min-h-11 px-1" label="Repetidos también en el PDF" />
				<div v-help="colorHelp" class="color-by grid gap-1 px-1 pt-1">
					<span id="color-by-label" class="text-sm">Colorear al leer</span>
					<div class="score-layer" role="group" aria-labelledby="color-by-label">
						<button v-for="option in colorOptions" :key="option.value" :aria-pressed="song.colorBy === option.value"
							@click="song.colorBy = option.value">{{ option.label }}</button>
					</div>
					<p v-if="colorNote" class="max-w-52 text-xs text-slate-600" role="status">{{ colorNote }}</p>
				</div>
				<USwitch v-if="portraitEditor" v-model="showNav" class="items-center min-h-11 px-1" label="Mostrar navegación" />
				<USwitch v-if="!mobile" v-model="song.horizontalView" class="items-center min-h-11 px-1" label="Vista horizontal" />
			</div>
		</template>
	</UPopover>
</template>

<style scoped>
/* Nuxt UI mide el recorrido del pulgar contando ambos bordes de 2 px. */
.view-menu :deep([role="switch"]) { border:2px solid transparent }
.color-by .score-layer { display:flex }
.color-by .score-layer button { flex:1; min-height:40px }
</style>

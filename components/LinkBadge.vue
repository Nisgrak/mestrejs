<template>
	<UPopover :content="{ side: 'bottom', align: 'start' }">
		<button v-if="copies" v-bind="$attrs" type="button" class="link-badge" :aria-label="`${name}: ${same}`"><template v-if="toEnd"><span class="link-wide">igual </span>hasta el final</template><template v-else>{{ same.length > 14 ? `igual en ${copies.length} más` : same }}</template></button>
		<button v-else v-bind="$attrs" type="button" class="link-badge" :aria-label="`${name}: como el ${source + 1}`">como el {{ source + 1 }}</button>
		<template #content>
			<div v-if="copies" class="repeat-pop">
				<p>{{ name }}: {{ same }}</p>
				<p class="link-hint">Suena igual en esos compases y por eso no se vuelve a escribir.</p>
				<UButton block variant="ghost" color="neutral" class="justify-start text-left" icon="i-lucide-eye" @click="() => { songStore.showCopies = true }">Mostrar compases repetidos</UButton>
				<UButton v-if="!reading" block variant="ghost" color="neutral" class="justify-start text-left" icon="i-lucide-unlink" @click="emit('unlink', copies)">Hacer independientes</UButton>
			</div>
			<div v-else class="repeat-pop">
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
import { barRanges } from '../utils/linkedBars'

// Marks a bar that copies another one of the same instrument, or an original whose copies are not
// written (`copies`), and opens the actions on the link.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ name: string, row: number, source: number, copies?: number[], rows?: number, reading?: boolean }>()
const emit = defineEmits<{ go: [row: number], unlink: [rows?: number[]] }>()
const songStore = useSongStore()
// Every bar from here to the last one of the section.
const toEnd = computed(() => props.row + (props.copies?.length ?? 0) === (props.rows ?? 0) - 1)
const same = computed(() => toEnd.value ? 'igual hasta el final' : `igual en ${barRanges(props.copies ?? [])}`)
</script>

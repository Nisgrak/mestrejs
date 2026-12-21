<script setup lang="ts">
import { withMordente, type Sticking } from '@/utils/sticking'

const props = defineProps<{
	hits: string[]
	selected: string
	sticking?: Record<string, Sticking>
}>()
const emit = defineEmits<{
	select: [key: string]
	change: [value?: Sticking]
	fill: []
	alternate: [first: 'D' | 'I']
	invert: []
}>()
const index = computed(() => props.hits.indexOf(props.selected))
const pending = computed(() => props.hits.filter(key => !props.sticking?.[key]))
const current = computed(() => props.sticking?.[props.selected])
const pendingFlam = ref(false)
const flam = computed(() => pendingFlam.value || current.value?.length === 2)
watch(() => props.selected, () => { pendingFlam.value = false })
function toggleFlam() {
	if (current.value) emit('change', withMordente(current.value, !flam.value))
	else pendingFlam.value = !pendingFlam.value
}
function assign(side: 'I' | 'D') {
	if (index.value < 0) return
	const hit = props.selected
	const key = props.hits.slice(index.value + 1).find(k => !props.sticking?.[k])
		?? pending.value.find(k => k !== hit)
	emit('change', withMordente(side, flam.value))
	pendingFlam.value = false
	if (key) emit('select', key)
}
function handleKey(event: KeyboardEvent) {
	if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[role="dialog"]')) return
	if ((event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable=true]')) return
	const side = event.key.toUpperCase()
	if (side === 'I' || side === 'D') {
		event.preventDefault()
		assign(side)
	}
}
onMounted(() => window.addEventListener('keydown', handleKey))
onUnmounted(() => window.removeEventListener('keydown', handleKey))
</script>

<template>
	<div v-if="hits.length" class="hand-pass">
		<span role="status">{{ hits.length - pending.length }}/{{ hits.length }} {{ pending.length ? 'con mano' : 'completos' }}</span>
		<div class="pass-keys">
			<button aria-label="Golpe anterior" :disabled="index <= 0" @click="emit('select', hits[index - 1])"><UIcon name="i-lucide-chevron-left" /></button>
			<button class="side" :aria-label="flam ? 'dI · Asignar izquierda con flam' : 'Asignar izquierda'" @click="assign('I')"><sup v-if="flam">d</sup>I</button>
			<button class="side" :aria-label="flam ? 'iD · Asignar derecha con flam' : 'Asignar derecha'" @click="assign('D')"><sup v-if="flam">i</sup>D</button>
			<FlamButton :active="flam" @click="toggleFlam" />
			<button aria-label="Siguiente golpe" :disabled="index >= hits.length - 1" @click="emit('select', hits[index + 1])"><UIcon name="i-lucide-chevron-right" /></button>
		</div>
		<button v-help="{ title: 'Borrador', text: 'Quita la mano del golpe seleccionado. El golpe se mantiene.' }" aria-label="Borrador" title="Borrador" :disabled="!sticking?.[selected]" @click="emit('change')"><UIcon name="i-lucide-eraser" /></button>
		<HandActions :has-pending="!!pending.length" :can-invert="!!sticking"
			@fill="emit('fill')" @alternate="emit('alternate', $event)" @invert="emit('invert')" />
	</div>
	<span v-else>Este corte aún no tiene golpes. Escríbelos en Golpes para asignarles mano.</span>
</template>

<style scoped>
.hand-pass,.pass-keys { display:flex; align-items:center; gap:4px; flex-wrap:wrap }
.hand-pass { flex:1; justify-content:center; font-size:13px }
button, :deep(.hand-actions) { display:inline-flex; align-items:center; justify-content:center; min-width:38px; min-height:42px; background:#f4f4f5; border-radius:6px; padding:0 7px; cursor:pointer }
button:disabled { opacity:var(--mestre-disabled) }
.side { background:#fce7f3; color:#be185d; font-size:20px; font-weight:700; min-width:70px }
.side + .side { background:#dbeafe; color:#1e40af }
.side:active { box-shadow:inset 0 0 0 2px #7c2d12 }
@media(max-width:600px) {
	.hand-pass { flex-basis:100% }
	.pass-keys { order:-1; width:100%; flex-wrap:nowrap }
	.side { flex:1; min-height:50px }
}
</style>

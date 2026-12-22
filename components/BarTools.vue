<template>
	<div class="writing-dock bar-tools" role="group" aria-label="Compases elegidos">
		<div class="bar-tools-row">
			<div class="bar-tools-head">
				<strong>{{ capital(rowsLabel(from, to)) }}</strong>
				<UDropdownMenu :items="meterItems">
					<UButton variant="outline" color="neutral" trailing-icon="i-lucide-chevron-down" :aria-label="`${meter}, pulsos de los compases elegidos`">{{ meter }}</UButton>
				</UDropdownMenu>
			</div>
			<UButton icon="i-lucide-repeat" :variant="open ? 'outline' : 'solid'" :aria-expanded="open" @click="() => { open = !open }">Repetir</UButton>
			<UButton variant="outline" color="neutral" icon="i-lucide-copy" @click="emit('duplicate')">Duplicar</UButton>
			<UButton variant="outline" color="neutral" icon="i-lucide-trash-2" :disabled="to - from + 1 >= rows" @click="emit('remove')">Borrar</UButton>
			<UButton variant="ghost" color="neutral" icon="i-lucide-undo-2" aria-label="Deshacer" title="Deshacer" :disabled="!canUndo" @click="emit('undo')" />
			<UButton variant="ghost" color="neutral" icon="i-lucide-x" aria-label="Cerrar" title="Cerrar" @click="emit('close')" />
		</div>
		<div v-if="open" class="repeat-panel">
			<div v-if="voices.length > 1" class="repeat-field" role="group" aria-label="Quién repite">
				<span aria-hidden="true">Quién</span>
				<button type="button" :aria-pressed="!voice" @click="who = ''">Todos</button>
				<button v-for="item in voices" :key="item.id" type="button" :aria-pressed="voice?.id === item.id" @click="who = item.id">{{ item.name }}</button>
			</div>
			<div class="repeat-field" role="group" aria-label="Cuánto se repite">
				<span aria-hidden="true">Cuánto</span>
				<button type="button" aria-label="Una vez menos" :disabled="!untilEnd && times <= 2" @click="step(-1)"><UIcon name="i-lucide-minus" /></button>
				<output>{{ untilEnd ? '–' : `×${times}` }}</output>
				<button type="button" aria-label="Una vez más" :disabled="!untilEnd && times >= MAX_ROW_REPEATS" @click="step(1)"><UIcon name="i-lucide-plus" /></button>
				<button v-if="voice" type="button" :disabled="to >= rows - 1" :aria-pressed="untilEnd" @click="untilEnd = true">Hasta el final</button>
			</div>
			<div class="repeat-apply">
				<p aria-live="polite">{{ preview }}</p>
				<template v-if="!voice && touching.length === 1">
					<UButton variant="ghost" color="neutral" @click="emit('change', expandRepeat(section, existing))">Escribir cada vuelta</UButton>
					<UButton variant="ghost" color="neutral" @click="emit('change', removeRowRepeat(section, existing))">Quitar repetición</UButton>
				</template>
				<UButton v-if="voice && copies.length" variant="ghost" color="neutral" @click="makeIndependent">Hacer independiente</UButton>
				<UButton @click="apply">Aplicar</UButton>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { Section } from '../stores/songStore'
import { getLinks, unlinkRows } from '../utils/linkedBars'
import { expandRepeat, getRowRepeats, MAX_ROW_REPEATS, removeRowRepeat, repeatVoice, setRowRepeat } from '../utils/rowRepeats'
import { getRowMeter } from '../utils/sectionCut'

// Everything that can be done to the bars picked by their number.
// `change` carries the new section and, when it wrote over hits, what to tell the user.
const props = defineProps<{ section: Section, from: number, to: number, rowPulses: number[], canUndo: boolean }>()
const emit = defineEmits<{ change: [section: Section, replaced?: string], resize: [pulses: number], duplicate: [], remove: [], undo: [], close: [] }>()
const open = defineModel<boolean>('open', { default: false })
const songStore = useSongStore()

const rows = computed(() => props.rowPulses.length)
const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
function rowsLabel(from: number, to: number) {
	return from === to ? `compás ${from + 1}` : `compases ${from + 1}–${to + 1}`
}

const pickedPulses = computed(() => [...new Set(props.rowPulses.slice(props.from, props.to + 1))])
const meter = computed(() => {
	const names = new Set(props.rowPulses.slice(props.from, props.to + 1).map((pulses, i) => getRowMeter(props.section, pulses, props.from + i)))
	return names.size === 1 ? [...names][0] : 'Varios'
})
const meterItems = computed(() => Array.from({ length: 8 }, (_, i) => ({
	label: `${getRowMeter(props.section, i + 1, -1)} · ${i + 1} ${i ? 'pulsos' : 'pulso'}`,
	type: 'checkbox' as const,
	checked: pickedPulses.value.length === 1 && pickedPulses.value[0] === i + 1,
	onSelect: () => emit('resize', i + 1)
})))

const voices = computed(() => props.section.instruments.map(({ id, alias, type }) => ({ id, name: alias || songStore.instruments[type].name })))
const who = ref('')
const voice = computed(() => voices.value.length > 1 ? voices.value.find(({ id }) => id === who.value) : undefined)
const instrument = computed(() => props.section.instruments.find(({ id }) => id === voice.value?.id))
const times = ref(2)
const untilEnd = ref(false)

const repeats = computed(() => getRowRepeats(props.section))
const touching = computed(() => repeats.value.filter(r => r.to >= props.from && r.from <= props.to))
const existing = computed(() => repeats.value.indexOf(touching.value[0]))
watch([() => props.from, () => props.to, who, open, existing], () => {
	times.value = voice.value ? 2 : Math.max(2, ...touching.value.map(r => r.times))
	untilEnd.value = !!voice.value && props.to < rows.value - 1
}, { immediate: true })
function step(by: number) {
	if (untilEnd.value) untilEnd.value = false
	else times.value = Math.min(MAX_ROW_REPEATS, Math.max(2, times.value + by))
}

const end = computed(() => untilEnd.value ? rows.value - 1 : props.to + (props.to - props.from + 1) * (times.value - 1))
// Bars of the voice with hits of their own that the repeat would write over.
const replaced = computed(() => {
	if (!instrument.value) return []
	const links = getLinks(instrument.value)
	return instrument.value.noteLines.flatMap((line, row) => row > props.to && row <= end.value && !links.has(row) && line.flat(2).some(Boolean) ? [row + 1] : [])
})
const replacedLabel = computed(() => replaced.value.length === 1 ? `el compás ${replaced.value[0]}`
	: replaced.value.length < 4 ? `los compases ${replaced.value.slice(0, -1).join(', ')} y ${replaced.value.at(-1)}`
	: `${replaced.value.length} compases`)
const preview = computed(() => {
	if (!voice.value) {
		const from = Math.min(props.from, ...touching.value.map(r => r.from))
		const to = Math.max(props.to, ...touching.value.map(r => r.to))
		return from === to ? `El compás ${from + 1} sonará ${times.value} veces. Se escribe una sola vez.`
			: `Los compases ${from + 1}–${to + 1} sonarán ${times.value} veces. Se escriben una sola vez.`
	}
	const added = Math.max(0, end.value - rows.value + 1)
	return `${voice.value.name} tocará lo mismo hasta el compás ${end.value + 1}.`
		+ (added ? ` ${added === 1 ? 'Se añade 1 compás' : `Se añaden ${added} compases`} al corte.` : ' Las demás voces no cambian.')
		+ (replaced.value.length ? ` Sustituye lo que tenía en ${replacedLabel.value}.` : '')
})
function apply() {
	if (instrument.value) {
		emit('change', repeatVoice(props.section, instrument.value.id, props.from, props.to, end.value),
			replaced.value.length ? `${voice.value!.name}: se ha sustituido ${replacedLabel.value}` : undefined)
	} else emit('change', setRowRepeat(props.section, props.from, props.to, times.value))
	open.value = false
}

// Copies touched by the picked bars: the copy itself or its original is picked.
const copies = computed(() => !instrument.value ? [] : [...getLinks(instrument.value)]
	.filter(pair => pair.some(row => row >= props.from && row <= props.to)).map(([copy]) => copy))
function makeIndependent() {
	emit('change', { ...props.section, instruments: props.section.instruments.map(item => item === instrument.value ? unlinkRows(item, copies.value) : item) })
	open.value = false
}
</script>

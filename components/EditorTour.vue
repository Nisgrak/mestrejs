<template>
	<Teleport to="body">
		<div v-show="!paused" class="tour no-print">
			<div class="tour-shade" :style="{ clipPath: `path('${shade}')` }" />
			<div v-for="(hole, i) in holes" :key="i" class="tour-ring" :style="{ left: hole.left + 'px', top: hole.top + 'px', width: hole.right - hole.left + 'px', height: hole.bottom - hole.top + 'px' }" />
			<section ref="card" class="tour-card" aria-label="Recorrido guiado" :class="{ ready }" :style="{ left: spot.left + 'px', top: spot.top + 'px' }">
				<div class="tour-head">
					<p v-if="step" class="tour-count">Paso {{ index + 1 }} de {{ tourSteps.length }}<span v-if="step.isNew" class="tour-new">Nuevo</span></p>
					<p v-else class="tour-count">{{ index < 0 ? 'Unos 2 minutos' : 'Recorrido completado' }}</p>
					<UButton color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Salir del recorrido" @click="emit('leave', 'back')" />
				</div>
				<div v-if="step" class="tour-bar" aria-hidden="true"><i :style="{ width: 100 * (index + 1) / tourSteps.length + '%' }" /></div>
				<h2 ref="heading" tabindex="-1">{{ step?.title ?? (index < 0 ? 'Aprende MestreJS tocando' : '¡Ya puedes escribir tu partitura!') }}</h2>
				<p>{{ step?.text ?? (index < 0
					? 'Vas a escribir, escuchar y poner las manos en una partitura de práctica. La tuya no se toca y puedes salir cuando quieras.'
					: 'Si dudas con algo, abre el menú marcado arriba: ahí están la guía completa y este recorrido. Para contarnos errores o ideas, usa Contacto.') }}</p>
				<p v-if="step?.task" class="tour-task" :class="{ done }" role="status">
					<UIcon :name="done ? 'i-lucide-circle-check' : 'i-lucide-pointer'" aria-hidden="true" />
					<span>{{ done ? step.task.done : step.task.text }}</span>
				</p>
				<div class="tour-actions">
					<template v-if="step">
						<UButton color="neutral" variant="ghost" icon="i-lucide-arrow-left" @click="go(index - 1)">Atrás</UButton>
						<UButton :variant="step.task && !done ? 'outline' : 'solid'" trailing-icon="i-lucide-arrow-right" @click="go(index + 1)">{{ index === tourSteps.length - 1 ? 'Terminar' : 'Siguiente' }}</UButton>
					</template>
					<template v-else-if="index < 0">
						<UButton color="neutral" variant="ghost" @click="emit('leave', 'back')">Ahora no</UButton>
						<UButton trailing-icon="i-lucide-arrow-right" @click="go(0)">Empezar</UButton>
					</template>
					<template v-else>
						<UButton color="neutral" variant="ghost" @click="emit('leave', 'guide')">Ver la guía</UButton>
						<UButton @click="emit('leave', 'score')">{{ hasScore ? 'Volver a mi partitura' : 'Empezar mi partitura' }}</UButton>
					</template>
				</div>
			</section>
		</div>
	</Teleport>
</template>

<script setup lang="ts">
import { mergeRects, placeCard, shadePath, tourSteps, type Rect, type TourStage, type TourTask } from '../utils/tour'

// Guided tour over the real editor. It only looks at the editor through `progress` and asks it to
// show each step's stage; every task is optional.
const props = defineProps<{
	start?: string
	hasScore: boolean
	// A value per task that changes when the user does it; `true` means it is done already.
	progress: Record<TourTask, unknown>
	prepare: (stage: TourStage) => Promise<void>
}>()
const emit = defineEmits<{ leave: [to: 'back' | 'guide' | 'score'] }>()

const index = ref(-1)
const step = computed(() => tourSteps[index.value])
const card = ref<HTMLElement>()
const heading = ref<HTMLElement>()
const done = ref(false)
const ready = ref(false)
const paused = ref(false)
const holes = ref<Rect[]>([])
const spot = ref({ left: 0, top: 0 })
const screen = ref({ width: 0, height: 0 })
const shade = computed(() => shadePath(screen.value.width, screen.value.height, holes.value))

const visible = (element: Element) => {
	const { width, height, right, left } = element.getBoundingClientRect()
	return width > 0 && height > 0 && right > 0 && left < window.innerWidth
}
function findTargets() {
	if (!step.value) return index.value < 0 ? [] : [...document.querySelectorAll('[data-tour="help"]')].filter(visible)
	return step.value.targets.flatMap(group =>
		group.map(selector => [...document.querySelectorAll(selector)].find(visible)).find(Boolean) ?? [])
}

let before: unknown
// Changes count only once the step is on screen, not while the editor gets ready for it.
let armed = false
let run = 0
async function go(to: number) {
	const current = ++run
	index.value = Math.min(tourSteps.length, Math.max(-1, to))
	done.value = armed = false
	await props.prepare(step.value?.stage ?? {})
	if (current !== run) return
	const task = step.value?.task?.id
	before = task && props.progress[task]
	armed = true
	scrollToTarget()
	measure()
	await nextTick()
	heading.value?.focus({ preventScroll: true })
}
watch(() => step.value?.task && props.progress[step.value.task.id], value => {
	if (armed && step.value?.task && value !== before) done.value = true
})

// Parts of the score go right under the toolbar, which leaves the most room for the card.
function scrollToTarget() {
	const targets = findTargets()
	// Sideways first: the horizontal view and its tools scroll on their own.
	for (const element of targets) if (element.closest('.section')) element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
	const target = targets.find(element => element.closest('[data-notes-scroll-root]') && !element.closest('aside, .writing-dock'))
	if (!target) return window.scrollTo({ top: 0, behavior: 'instant' })
	const toolbar = document.querySelector('[data-playback-toolbar]')?.getBoundingClientRect().bottom ?? 0
	window.scrollBy({ top: target.getBoundingClientRect().top - toolbar - 36, behavior: 'instant' })
}

// The editor moves under the tour (layout changes, scrolling, rotation), so follow it every frame.
let signature = ''
function measure() {
	// A dialog of the editor (help on long press) takes over until it closes.
	paused.value = !!document.querySelector('[role="dialog"]:not([data-state="closed"])')
	const next = mergeRects(findTargets().map(element => element.getBoundingClientRect()), 6)
	const size = { width: card.value?.offsetWidth ?? 0, height: card.value?.offsetHeight ?? 0 }
	const view = { width: window.innerWidth, height: window.innerHeight }
	const key = JSON.stringify([next, size, view])
	if (key === signature) return
	signature = key
	holes.value = next
	screen.value = view
	spot.value = placeCard(next, size, view)
}
let frame = 0
function follow() {
	measure()
	frame = requestAnimationFrame(follow)
}

function onKey(event: KeyboardEvent) {
	// Escape stops the playback first, and closes any open dialog or menu before leaving the tour.
	if (event.key !== 'Escape' || event.defaultPrevented || paused.value || props.progress.listen === true) return
	if (document.querySelector('[role="menu"], [role="listbox"]')) return
	emit('leave', 'back')
}

const startAt = (id?: string) => go(tourSteps.findIndex(item => item.id === id))
watch(() => props.start, startAt)
onMounted(async () => {
	document.body.classList.add('touring')
	window.addEventListener('keydown', onKey, true)
	await startAt(props.start)
	follow()
	ready.value = true
})
onBeforeUnmount(() => {
	document.body.classList.remove('touring')
	window.removeEventListener('keydown', onKey, true)
	cancelAnimationFrame(frame)
})
</script>

<style>
/* Above the editor, its bars and its side panel, under dialogs, menus and notices. */
.tour-shade { position:fixed; inset:0; z-index:51; background:rgb(24 24 27 / .55) }
.tour-ring { position:fixed; z-index:51; border-radius:10px; box-shadow:0 0 0 3px var(--ui-primary); pointer-events:none }
.tour-card {
	position:fixed; z-index:52; width:min(360px, calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow-y:auto;
	padding:12px 16px 14px; border-radius:14px; background:white; color:#27272a; box-shadow:0 12px 40px rgb(24 24 27 / .3);
	font-size:15px; line-height:1.45; opacity:0;
}
.tour-card.ready { opacity:1 }
.tour-head { display:flex; align-items:center; justify-content:space-between; margin-right:-8px }
.tour-count { display:flex; align-items:center; gap:8px; font-size:13px; color:#52525b; font-variant-numeric:tabular-nums }
.tour-new { padding:1px 8px; border-radius:999px; background:var(--mestre-orange-light); color:var(--mestre-orange-dark); font-size:12px; font-weight:700 }
.tour-bar { height:4px; margin:2px 0 10px; border-radius:4px; background:#f3f2f0; overflow:hidden }
.tour-bar i { display:block; height:100%; border-radius:4px; background:var(--ui-primary); transition:width .25s ease-out }
.tour-card h2 { font-size:18px; font-weight:700; line-height:1.25; margin-bottom:4px; text-wrap:balance }
.tour-card h2:focus { outline:none }
.tour-task { display:flex; align-items:center; gap:8px; margin-top:10px; padding:8px 10px; border-radius:8px; background:var(--mestre-orange-light); color:var(--mestre-orange-dark); font-weight:600 }
.tour-task.done { background:#ecfdf5; color:#065f46 }
.tour-task > :first-child { flex:none; font-size:18px }
.tour-actions { display:flex; justify-content:space-between; gap:8px; margin-top:12px }
.tour-actions button { min-height:42px; padding-inline:14px }
.touring [data-reka-popper-content-wrapper] { z-index:60 !important }
@media (prefers-reduced-motion:no-preference) {
	.tour-card.ready { transition:opacity .15s ease-out, left .2s ease-out, top .2s ease-out }
	.tour-ring { animation:tour-ring 1.6s ease-out 3 }
	@keyframes tour-ring { 50% { box-shadow:0 0 0 7px rgb(228 124 68 / .55) } }
}
@media (max-height:620px) {
	.tour-card { font-size:14px; padding:6px 14px 10px; width:min(330px, calc(100vw - 24px)) }
	.tour-bar { margin-bottom:6px }
	.tour-task { margin-top:6px; padding:5px 10px }
	.tour-actions { margin-top:8px }
}
</style>

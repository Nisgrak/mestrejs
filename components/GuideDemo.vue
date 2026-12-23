<script setup lang="ts">
import type { SongSection } from '#build/components'
import type { Section } from '../stores/songStore'
import { createDemoSection } from '../utils/practiceScore'
import { isMobileScreen } from '../utils/viewport'

// A working piece of the editor inside the guide. It lives only on this page.
const props = defineProps<{ kind: 'golpes' | 'digitacion' | 'compases', label: string }>()
const section = shallowRef<Section>()
const mobile = ref(false)
const reading = ref(false)
const view = ref<InstanceType<typeof SongSection>>()

async function reset() {
	view.value?.pause()
	reading.value = false
	section.value = createDemoSection(props.kind)
	await nextTick()
	view.value?.showTools(props.kind === 'digitacion')
}
function fit() { mobile.value = isMobileScreen() }
onMounted(() => {
	fit()
	window.addEventListener('resize', fit)
	void reset()
})
onBeforeUnmount(() => window.removeEventListener('resize', fit))
</script>

<template>
	<figure class="guide-demo">
		<figcaption><span><strong>Pruébalo aquí.</strong> {{ label }}</span>
			<UButton color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" @click="reset">Reiniciar</UButton>
		</figcaption>
		<div class="guide-demo-stage" :class="kind">
			<SongSection v-if="section" ref="view" v-model:reading="reading" :section="section" :mobile="mobile" :horizontal-view="false" show-hands @update:section="section = $event" />
		</div>
	</figure>
</template>

<style>
.guide-demo { margin:18px 0; border:1px solid #e4e0db; border-radius:12px; overflow:hidden; background:white }
.guide-demo figcaption { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:8px 8px 8px 14px; background:#f8f6f4; font-size:14px }
/* Room for the editor before it loads, so the text below does not jump. */
.guide-demo-stage { min-height:270px }
.guide-demo-stage.compases { min-height:380px }
/* The tools stay in place here: there is no bar at the foot of the screen to rest on. */
.guide-demo .writing-dock { position:static }
@media (max-width:1023px) {
	.guide-demo-stage { min-height:400px }
	.guide-demo-stage.compases { min-height:600px }
	.guide-demo button { min-height:40px }
	.guide-demo .bar-number { min-height:0 }
}
</style>

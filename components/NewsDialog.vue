<script setup lang="ts">
const { newsOpen } = useNews()

const news = [
	{ icon: 'i-lucide-hand', title: 'Digitación', text: 'La mano de cada golpe.', step: 'digitacion' },
	{ icon: 'i-lucide-repeat', title: 'Repetir compases', text: 'Toca el número de un compás.', step: 'compases' },
	{ icon: 'i-lucide-palette', title: 'Leer en colores', text: 'Distingue las manos al ensayar.', step: 'leer' }
]

// Start at the title for screen readers, rather than ringing the close button.
function focusDialog(event: Event) {
	event.preventDefault()
	;(event.target as HTMLElement | null)?.focus?.()
}

async function go(to: string) {
	newsOpen.value = false
	await navigateTo(to)
}
</script>

<template>
	<UModal v-model:open="newsOpen" title="Novedades en MestreJS" description="Digitación, repetición de compases y lectura en colores"
		:content="{ onOpenAutoFocus: focusDialog }"
		:ui="{ content: 'sm:max-w-sm divide-y-0', header: 'min-h-0 px-4 pt-3 pb-1 sm:px-5', description: 'sr-only', close: 'top-2 end-2', body: 'px-4 py-1 sm:px-5 sm:py-1', footer: 'justify-between px-4 pt-3 pb-4 sm:px-5' }">
		<template #body>
			<ul>
				<li v-for="item in news" :key="item.step" class="flex items-center gap-3 py-1.5">
					<UIcon :name="item.icon" class="size-5 shrink-0 text-primary" />
					<div class="min-w-0 flex-1 leading-snug">
						<h3 class="font-semibold">{{ item.title }}</h3>
						<p class="text-sm text-slate-600">{{ item.text }}</p>
					</div>
					<UButton variant="soft" class="shrink-0" :aria-label="`Probar: ${item.title}`" @click="go(`/canvas?practica=${item.step}`)">Probar</UButton>
				</li>
			</ul>
			<div class="mt-2 flex items-center gap-3 rounded-lg bg-[#f6f4f2] py-2 ps-3 pe-2">
				<p class="flex-1 text-sm leading-snug"><strong>¿Algo falla o falta algo?</strong> Escríbenos desde Contacto, en el menú <UIcon name="i-lucide-circle-help" class="inline-block size-4 align-[-3px]" role="img" aria-label="de ayuda" />.</p>
				<UButton color="neutral" variant="outline" class="shrink-0" icon="i-lucide-message-circle" @click="go('/contact?asunto=Comentarios sobre las novedades')">Contacto</UButton>
			</div>
		</template>
		<template #footer>
			<UButton color="neutral" variant="ghost" icon="i-lucide-route" class="-ms-2.5" @click="go('/canvas?practica')">Ver el recorrido</UButton>
			<UButton @click="() => { newsOpen = false }">Entendido</UButton>
		</template>
	</UModal>
</template>

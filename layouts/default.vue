<template>
	<div class="min-h-screen bg-white text-slate-900">
		<header class="no-print relative z-40 border-b border-black/10 bg-[var(--ui-primary)] text-white backdrop-blur">
			<div class="flex w-full items-center justify-between gap-1.5 px-2 py-1.5 md:gap-3 md:py-2 md:px-3">
				<button class="flex min-w-0 cursor-pointer items-center gap-1.5 leading-none md:gap-2" @click="navigateTo({ name: 'Canvas' })">
					<img src="/logo-mestrejs.svg" height="42" width="42" class="h-9 w-9 md:h-[42px] md:w-[42px]" alt="MestreJS Logo" loading="eager" />
					<span class="hidden text-base tracking-tight md:text-lg" :class="songStore.user ? 'min-[430px]:inline' : 'min-[360px]:inline'">
						<span class="font-light">Mestre</span><span class="font-semibold">JS</span>
					</span>
				</button>

				<div v-if="!songStore.user" class="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
					<UTooltip text="Ir a inicio de sesión">
						<UButton size="xs" color="primary" variant="soft" class="min-h-9 whitespace-nowrap border-transparent bg-white/30 px-2 text-zinc-900 hover:bg-white/50 md:text-sm" :to="{ name: 'LoginPage' }">
							Entrar
						</UButton>
					</UTooltip>
					<UTooltip text="Ir a registro">
						<UButton size="xs" color="primary" variant="soft" class="min-h-9 whitespace-nowrap border-transparent bg-white/30 px-2 text-zinc-900 hover:bg-white/50 md:text-sm" :to="{ name: 'RegisterPage' }">
							Registro
						</UButton>
					</UTooltip>
				</div>
				<div v-else class="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
					<UTooltip text="Ver listado de partituras">
						<UButton size="xs" color="primary" variant="soft" class="min-h-9 whitespace-nowrap border-transparent bg-white/30 px-2 text-zinc-900 hover:bg-white/50 md:text-sm" :to="{ name: 'ListPartituresPage' }">Partituras</UButton>
					</UTooltip>
					<UTooltip text="Gestionar páginas públicas">
						<UButton size="xs" color="primary" variant="soft" class="min-h-9 whitespace-nowrap border-transparent bg-white/30 px-2 text-zinc-900 hover:bg-white/50 md:text-sm" :to="{ name: 'ListPublicPages' }">Páginas</UButton>
					</UTooltip>
					<UTooltip text="Cerrar sesión">
						<UButton size="xs" color="primary" variant="soft" class="min-h-9 whitespace-nowrap border-transparent bg-white/30 px-2 text-zinc-900 hover:bg-white/50 md:text-sm" @click="logout">
							Salir
						</UButton>
					</UTooltip>
				</div>
				<UDropdownMenu :items="helpItems" :content="{ align: 'end' }">
					<UButton variant="ghost" class="min-h-9 shrink-0 text-zinc-900 hover:bg-white/30 md:text-sm" icon="i-lucide-circle-help" aria-label="Ayuda" data-tour="help">
						<span class="hidden md:inline">Ayuda</span>
					</UButton>
				</UDropdownMenu>
			</div>
		</header>

		<main>
			<slot />
		</main>

		<NewsDialog />

	</div>
</template>

<script lang="ts" setup>
let songStore = useSongStore()
const { logout: logoutDirectus } = useDirectusAuth()
const { openNews } = useNews()

const helpItems = [
	[
		{ label: 'Recorrido guiado', icon: 'i-lucide-route', onSelect: () => navigateTo('/canvas?practica') },
		{ label: 'Guía de uso', icon: 'i-lucide-book-open', to: { name: 'Guide' } },
		{ label: 'Novedades', icon: 'i-lucide-sparkles', onSelect: openNews }
	],
	[{ label: 'Contacto', icon: 'i-lucide-message-circle', to: { name: 'Contact' } }]
]

const logout = async () => {
	await logoutDirectus()
	songStore.user = undefined
}
</script>

<style>
@media print {
	.no-print {
		display: none !important;
	}
}

</style>

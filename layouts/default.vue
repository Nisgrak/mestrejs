<template>
	<div class="min-h-screen bg-white text-slate-900">
		<header class="no-print relative z-40 border-b border-black/10 bg-[var(--ui-primary)] text-white backdrop-blur">
			<div class="topbar">
				<NuxtLink :to="editorLink" class="topbar-logo" aria-label="MestreJS">
					<img src="/logo-mestrejs.svg" height="42" width="42" class="h-9 w-9 lg:h-[42px] lg:w-[42px]" alt="" loading="eager" />
					<span class="topbar-name"><span class="font-light">Mestre</span><span class="font-semibold">JS</span></span>
				</NuxtLink>

				<nav class="topbar-nav" aria-label="Principal">
					<NuxtLink v-for="page in pages" :key="page.label" :to="page.to" class="topbar-item" :aria-current="page.active ? 'page' : undefined">{{ page.label }}</NuxtLink>
					<UDropdownMenu :items="[learnItems]" :content="{ align: 'start' }" :ui="{ content: 'w-76' }">
						<button type="button" class="topbar-item" :class="{ 'ml-auto': songStore.user }" data-tour="help">Aprender<UIcon name="i-lucide-chevron-down" aria-hidden="true" /></button>
					</UDropdownMenu>
					<NuxtLink :to="contact.to" class="topbar-item" :aria-current="contact.active ? 'page' : undefined">Contacto</NuxtLink>
					<UDropdownMenu v-if="songStore.user" :items="accountItems" :content="{ align: 'end' }" :ui="{ content: 'min-w-48 max-w-80' }">
						<button type="button" class="topbar-item"><UIcon name="i-lucide-circle-user-round" aria-hidden="true" />Cuenta<UIcon name="i-lucide-chevron-down" aria-hidden="true" /></button>
					</UDropdownMenu>
					<template v-else>
						<NuxtLink :to="{ name: 'LoginPage' }" class="topbar-item ml-auto" :aria-current="route.name === 'LoginPage' ? 'page' : undefined">Entrar</NuxtLink>
						<NuxtLink :to="{ name: 'RegisterPage' }" class="topbar-item topbar-cta">Crear cuenta</NuxtLink>
					</template>
				</nav>

				<div class="topbar-compact">
					<NuxtLink v-if="songStore.user" :to="{ name: 'ListPartituresPage' }" class="topbar-item" :aria-current="route.name === 'ListPartituresPage' ? 'page' : undefined">Partituras</NuxtLink>
					<NuxtLink v-else :to="{ name: 'LoginPage' }" class="topbar-item topbar-cta">Entrar</NuxtLink>
					<UDropdownMenu :items="menuItems" :content="{ align: 'end' }" :ui="{ content: 'w-64 max-h-(--reka-dropdown-menu-content-available-height)' }">
						<button type="button" class="topbar-item topbar-menu" data-tour="help"><UIcon name="i-lucide-menu" aria-hidden="true" />Menú</button>
					</UDropdownMenu>
				</div>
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

const route = useRoute()

const inEditor = computed(() => route.name === 'Canvas' || route.name === 'Partiture')
// Already in the editor, its link must not swap the open score for an empty one.
const editorLink = computed(() => inEditor.value ? route.fullPath : { name: 'Canvas' })
const pages = computed(() => [
	{ label: 'Editor', icon: 'i-lucide-pencil', to: editorLink.value, active: inEditor.value },
	...(songStore.user ? [
		{ label: 'Mis partituras', icon: 'i-lucide-music', to: { name: 'ListPartituresPage' }, active: route.name === 'ListPartituresPage' },
		{ label: 'Páginas de grupo', icon: 'i-lucide-users', to: { name: 'ListPublicPages' }, active: route.name === 'ListPublicPages' }
	] : [])
])
const learnItems = computed(() => [
	{ label: 'Recorrido guiado', description: 'Aprende tocando, unos 2 minutos', icon: 'i-lucide-route', onSelect: () => navigateTo('/canvas?practica') },
	{ label: 'Guía de uso', description: 'Todas las funciones por temas', icon: 'i-lucide-book-open', to: { name: 'Guide' }, active: route.name === 'Guide' },
	{ label: 'Novedades', description: 'Lo último que hemos añadido', icon: 'i-lucide-sparkles', onSelect: openNews }
])
const contact = computed(() => ({ label: 'Contacto', icon: 'i-lucide-message-circle', to: { name: 'Contact' }, active: route.name === 'Contact' }))

const logout = async () => {
	await logoutDirectus()
	songStore.user = undefined
	if (route.meta.middleware === 'auth') await navigateTo({ name: 'Canvas' })
}
const signOut = { label: 'Cerrar sesión', icon: 'i-lucide-log-out', onSelect: logout }
// Tells which account is open, above the way out of it.
const accountItems = computed(() => [
	...(songStore.user?.email ? [[{ type: 'label' as const, label: songStore.user.email, class: 'font-normal' }]] : []),
	[signOut]
])
const menuItems = computed(() => [
	pages.value,
	[...learnItems.value.map(({ description, ...item }) => item), contact.value],
	...(songStore.user ? accountItems.value : [[{ label: 'Crear cuenta', icon: 'i-lucide-user-plus', to: { name: 'RegisterPage' } }]])
])
</script>

<style>
.topbar { display:flex; align-items:center; gap:8px; padding:6px 8px; color:#18181b }
.topbar-logo { display:flex; flex:none; align-items:center; gap:6px; border-radius:7px; color:white; line-height:1 }
.topbar-name { font-size:16px; letter-spacing:-.02em }
.topbar-nav { display:none; flex:1; align-items:center; gap:4px }
.topbar-compact { display:flex; align-items:center; gap:6px; margin-left:auto }
.topbar-item { display:inline-flex; align-items:center; gap:6px; min-height:40px; padding:0 12px; border-radius:7px; font-size:15px; white-space:nowrap; cursor:pointer }
.topbar-item:hover, .topbar-item[data-state=open] { background:rgb(255 255 255 / .25) }
.topbar-item[aria-current], .topbar-menu, .topbar-menu:hover, .topbar-menu[data-state=open] { background:rgb(255 255 255 / .4); font-weight:600 }
.topbar-cta, .topbar-cta:hover { background:white; font-weight:600 }
@media (min-width:1024px) {
	.topbar { gap:16px; padding:8px 12px }
	.topbar-name { font-size:18px }
	.topbar-nav { display:flex }
	.topbar-compact { display:none }
}
@media (max-width:359px) { .topbar-name { display:none } }
@media print {
	.no-print {
		display: none !important;
	}
}

</style>

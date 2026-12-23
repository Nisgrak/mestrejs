<template>
	<div class="mx-auto w-full max-w-5xl px-4 py-8">
		<UPageCard
			title="Páginas de grupo"
			description="Agrupa partituras en una página compartible con acceso por contraseña."
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<UInput v-if="pages.length > 1 || search" v-model="search" type="search" class="min-w-0 flex-1" icon="i-lucide-search" placeholder="Buscar páginas" aria-label="Buscar páginas" />
				<UButton color="primary" icon="i-lucide-plus" @click="() => { showDialogCreate = true }">
						Crear página
					</UButton>
			</div>

		<UAlert
			v-if="errorMessage"
			class="mb-4"
			color="error"
			variant="soft"
			title="No se pudieron cargar las páginas"
			:description="errorMessage"
		/>

		<div v-if="isLoading" class="space-y-3">
			<USkeleton class="h-16 w-full rounded-md" />
			<USkeleton class="h-16 w-full rounded-md" />
			<USkeleton class="h-16 w-full rounded-md" />
		</div>

		<template v-else>
			<div class="grid gap-3 md:hidden">
				<div
					v-if="filteredPages.length === 0"
					class="rounded-md border border-dashed border-slate-200 px-4 py-8 text-center text-slate-500"
				>
					{{ search ? 'Sin resultados. Prueba con otro nombre.' : 'No tienes páginas de grupo todavía.' }}
				</div>
				<article
					v-for="row in filteredPages"
					:key="row.id"
					class="grid cursor-pointer gap-2 rounded-md border border-slate-200 bg-white p-3 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-[480px]:flex min-[480px]:items-center min-[480px]:justify-between min-[480px]:gap-3"
					role="link"
					tabindex="0"
					:aria-label="`Abrir página de grupo ${row.name}`"
					@click="openPublicPage(row.id)"
					@keydown.enter.self.prevent="openPublicPage(row.id)"
					@keydown.space.self.prevent="openPublicPage(row.id)"
				>
					<div class="min-w-0">
						<h3 class="break-words text-base font-semibold leading-snug">{{ row.name }}</h3>
						<p class="mt-1 text-sm text-slate-500">
							{{ row.partitures?.length ?? 0 }} {{ (row.partitures?.length ?? 0) === 1 ? 'partitura' : 'partituras' }}
						</p>
					</div>

					<div class="flex flex-wrap justify-end gap-1 min-[480px]:shrink-0" @click.stop @keydown.stop>
						<UTooltip text="Editar página">
							<UButton
								color="neutral"
								variant="ghost"
								square
								size="lg"
								icon="i-lucide-pencil"
								aria-label="Editar página"
								@click="openEditDialog(row)"
							/>
						</UTooltip>
						<UTooltip text="Abrir página de grupo">
							<UButton
								color="neutral"
								variant="ghost"
								square
								size="lg"
								icon="i-lucide-eye"
								aria-label="Abrir página de grupo"
								:to="getPublicPath(row.id)"
							/>
						</UTooltip>
						<UTooltip text="Copiar enlace público">
							<UButton
								color="neutral"
								variant="ghost"
								square
								size="lg"
								icon="i-lucide-link"
								aria-label="Copiar enlace público"
								@click="copyPublicLink(row.id)"
							/>
						</UTooltip>
						<UTooltip text="Eliminar página">
							<UButton
								color="error"
								variant="ghost"
								square
								size="lg"
								icon="i-lucide-trash-2"
								aria-label="Eliminar página"
								@click="openDeleteDialog(row)"
							/>
						</UTooltip>
					</div>
				</article>
			</div>

			<div class="hidden overflow-x-auto md:block">
				<table class="w-full table-fixed border-collapse text-left">
					<colgroup>
						<col>
						<col class="w-40">
						<col class="w-48">
					</colgroup>
					<thead>
						<tr class="border-b border-slate-200">
							<th class="py-2">Nombre</th>
							<th class="py-2">Partituras</th>
							<th class="py-2 text-right">Acciones</th>
						</tr>
					</thead>
					<tbody>
						<tr v-if="filteredPages.length === 0">
							<td colspan="3" class="py-8 text-center text-slate-500">
								{{ search ? 'Sin resultados. Prueba con otro nombre.' : 'No tienes páginas de grupo todavía.' }}
							</td>
						</tr>
						<tr
							v-for="row in filteredPages"
							:key="row.id"
							class="cursor-pointer border-b border-slate-100 transition-colors hover:bg-slate-50 focus-within:bg-slate-50"
							tabindex="0"
							:aria-label="`Abrir página de grupo ${row.name}`"
							@click="openPublicPage(row.id)"
							@keydown.enter.self.prevent="openPublicPage(row.id)"
							@keydown.space.self.prevent="openPublicPage(row.id)"
						>
							<td class="py-2">{{ row.name }}</td>
							<td class="py-2">{{ row.partitures?.length ?? 0 }}</td>
							<td class="py-2">
								<div class="flex flex-wrap justify-end gap-2" @click.stop @keydown.stop>
									<UTooltip text="Editar página">
										<UButton
											color="neutral"
											variant="ghost"
											square
											icon="i-lucide-pencil"
											aria-label="Editar página"
											@click="openEditDialog(row)"
										/>
									</UTooltip>
									<UTooltip text="Abrir página de grupo">
										<UButton
											color="neutral"
											variant="ghost"
											square
											icon="i-lucide-eye"
											aria-label="Abrir página de grupo"
											:to="getPublicPath(row.id)"
										/>
									</UTooltip>
									<UTooltip text="Copiar enlace público">
										<UButton
											color="neutral"
											variant="ghost"
											square
											icon="i-lucide-link"
											aria-label="Copiar enlace público"
											@click="copyPublicLink(row.id)"
										/>
									</UTooltip>
									<UTooltip text="Eliminar página">
										<UButton
											color="error"
											variant="ghost"
											square
											icon="i-lucide-trash-2"
											aria-label="Eliminar página"
											@click="openDeleteDialog(row)"
										/>
									</UTooltip>
								</div>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</template>
	</UPageCard>

		<UModal
			v-model:open="showDeleteModal"
			title="Eliminar página"
			description="Esta acción no se puede deshacer."
		>
			<template #body>
				<div class="grid gap-3">
					<p>
						¿Seguro que quieres eliminar
						<strong>{{ deletingPageName }}</strong>?
					</p>
					<div class="flex justify-end gap-2">
						<UButton color="neutral" variant="ghost" @click="closeDeleteDialog">Cancelar</UButton>
						<UButton color="error" :loading="isDeleting" @click="confirmDeletePage">Eliminar</UButton>
					</div>
				</div>
			</template>
		</UModal>

		<UModal
			v-model:open="showDialogCreate"
			:title="editingPageId ? 'Editar página de grupo' : 'Crear página de grupo'"
			:description="editingPageId ? 'Actualiza nombre, contraseña y partituras de la página.' : 'Configura los datos para generar una nueva página con acceso público.'"
			:ui="{ content: 'sm:max-w-3xl' }"
		>
			<template #body>
				<form class="grid w-full gap-4" @submit.prevent="savePage">
					<UFormField label="Nombre" required class="w-full">
						<UInput v-model="loadedPage.name" class="w-full" />
					</UFormField>
					<UFormField
						label="Contraseña de acceso público"
						help="Quien tenga este enlace necesitará esta contraseña para ver las partituras."
						class="w-full"
					>
						<UInput
							v-model="loadedPage.password"
							type="password"
							:disabled="clearPasswordOnSave"
							:placeholder="editingPageId ? 'Deja vacío para mantener la actual' : 'Opcional'"
							class="w-full"
						/>
						<label v-if="editingPageId" class="mt-2 flex items-center gap-2 text-sm text-slate-600">
							<input
								v-model="clearPasswordOnSave"
								type="checkbox"
								class="h-4 w-4 rounded border-slate-300"
							>
							Quitar contraseña pública
						</label>
					</UFormField>
					<UFormField
						label="Partituras"
						help="Selecciona una o varias partituras para incluir en esta página."
						class="w-full"
					>
						<USelectMenu
							v-model="selectedPartitureIds"
							class="w-full"
							placeholder="Selecciona una o varias partituras"
							:items="partitureOptions"
							:search-input="{ placeholder: 'Buscar partitura...' }"
							value-key="value"
							label-key="label"
							multiple
						>
							<template #default>
								<span class="truncate">
									{{ selectedPartitureTriggerLabel }}
								</span>
							</template>
						</USelectMenu>
					</UFormField>
					<div class="mt-2 flex justify-end gap-2">
						<UButton color="neutral" variant="ghost" @click="closeDialog">Cancelar</UButton>
						<UButton color="primary" type="submit" :loading="isSaving">{{ editingPageId ? 'Actualizar' : 'Guardar' }}</UButton>
					</div>
				</form>
			</template>
		</UModal>
	</div>
</template>

<script lang="ts" setup>
interface PartitureLookup {
	id: string
	name: string
}

interface PagePartitureRelation {
	partiture_id?: string | PartitureLookup | null
}

interface PageRecord {
	id: string
	name: string
	password?: string | null
	partitures?: PagePartitureRelation[]
}

const toast = useToast()

definePageMeta({
	name: 'ListPublicPages',
	middleware: 'auth'
})

const pages = ref<PageRecord[]>([])
const search = shallowRef('')
const filteredPages = computed(() => {
	const query = search.value.trim().toLocaleLowerCase('es')
	return pages.value.filter(item => item.name.toLocaleLowerCase('es').includes(query))
})

const partitures = ref<Partiture[]>([])
const isLoading = ref(true)
const showDialogCreate = ref(false)
const showDeleteModal = ref(false)
const isSaving = ref(false)
const isDeleting = ref(false)
const errorMessage = ref('')
const selectedPartitureIds = ref<string[]>([])
const editingPageId = ref<string | null>(null)
const deletingPageId = ref<string | null>(null)
const deletingPageName = ref('')
const clearPasswordOnSave = ref(false)

const loadedPage = ref({
	name: '',
	password: ''
})

const partitureOptions = computed(() => {
	return partitures.value.map((partiture) => ({
		label: partiture.name,
		value: partiture.id
	}))
})

const selectedPartitureTriggerLabel = computed(() => {
	if (selectedPartitureIds.value.length === 0) {
		return 'Selecciona una o varias partituras'
	}

	if (selectedPartitureIds.value.length === 1) {
		const selectedId = selectedPartitureIds.value[0]
		const selected = partitureOptions.value.find((option) => option.value === selectedId)

		return selected?.label ?? '1 partitura seleccionada'
	}

	return `${selectedPartitureIds.value.length} partituras seleccionadas`
})

function getPublicPath(pageId: string) {
	return `/public/${pageId}`
}

async function openPublicPage(pageId: string) {
	await navigateTo(getPublicPath(pageId))
}

async function copyPublicLink(pageId: string) {
	const path = getPublicPath(pageId)
	await navigator.clipboard.writeText(`${window.location.origin}${path}`)
	toast.add({
		title: 'Enlace copiado',
		description: 'Comparte este enlace con tu público.',
		color: 'primary'
	})
}

function closeDialog() {
	showDialogCreate.value = false
	editingPageId.value = null
	loadedPage.value = { name: '', password: '' }
	selectedPartitureIds.value = []
	clearPasswordOnSave.value = false
}

function openDeleteDialog(page: PageRecord) {
	deletingPageId.value = page.id
	deletingPageName.value = page.name
	showDeleteModal.value = true
}

function closeDeleteDialog() {
	showDeleteModal.value = false
	deletingPageId.value = null
	deletingPageName.value = ''
}

function getPartitureId(relation: PagePartitureRelation) {
	if (!relation.partiture_id) {
		return null
	}

	if (typeof relation.partiture_id === 'string') {
		return relation.partiture_id
	}

	return relation.partiture_id.id ?? null
}

function openEditDialog(page: PageRecord) {
	editingPageId.value = page.id
	loadedPage.value = {
		name: page.name,
		password: ''
	}
	clearPasswordOnSave.value = false
	selectedPartitureIds.value = (page.partitures ?? [])
		.map((relation) => getPartitureId(relation))
		.filter((id): id is string => Boolean(id))
	showDialogCreate.value = true
}

async function savePage() {
	if (!loadedPage.value.name || isSaving.value) {
		return
	}

	isSaving.value = true

	try {
		const pagePayload: Partial<PageRecord> = {
			name: loadedPage.value.name.trim()
		}

		const normalizedPassword = loadedPage.value.password.trim()

		if (editingPageId.value) {
			await $fetch(`/api/pages/${editingPageId.value}`, {
				method: 'PATCH',
				body: {
					name: pagePayload.name,
					password: normalizedPassword,
					clearPassword: clearPasswordOnSave.value,
					partitureIds: selectedPartitureIds.value
				}
			})
		} else {
			await $fetch('/api/pages', {
				method: 'POST',
				body: {
					name: pagePayload.name,
					password: normalizedPassword,
					partitureIds: selectedPartitureIds.value
				}
			})
		}

		const wasEditing = Boolean(editingPageId.value)
		closeDialog()
		await loadPages()
		toast.add({
			title: wasEditing ? 'Página actualizada' : 'Página creada',
			description: wasEditing
				? 'Los cambios se han guardado correctamente.'
				: 'Tu página de grupo ya está disponible para compartir.',
			color: 'primary'
		})
	} catch {
		toast.add({
			title: editingPageId.value ? 'No se pudo actualizar la página' : 'No se pudo crear la página',
			color: 'error'
		})
	} finally {
		isSaving.value = false
	}
}

async function confirmDeletePage() {
	if (!deletingPageId.value || isDeleting.value) {
		return
	}

	isDeleting.value = true

	try {
		await $fetch(`/api/pages/${deletingPageId.value}`, {
			method: 'DELETE'
		})

		closeDeleteDialog()
		await loadPages()

		toast.add({
			title: 'Página eliminada',
			description: 'La página se eliminó correctamente.',
			color: 'primary'
		})
	} catch {
		toast.add({
			title: 'No se pudo eliminar la página',
			color: 'error'
		})
	} finally {
		isDeleting.value = false
	}
}

async function loadPages() {
	errorMessage.value = ''
	isLoading.value = true

	try {
		const temp = await $fetch<PageRecord[]>('/api/pages')

		pages.value = temp && temp.length !== 0 ? [...temp] : []
	} catch {
		pages.value = []
		errorMessage.value = 'Revisa tu sesión e inténtalo de nuevo.'
	} finally {
		isLoading.value = false
	}
}

async function loadPartitures() {
	const temp = await $fetch<Partiture[]>('/api/partitures')

	partitures.value = temp && temp.length !== 0 ? [...temp] : []
}

onMounted(async () => {
	await Promise.all([loadPages(), loadPartitures()])
})
</script>

<template>
	<div class="mx-auto w-full max-w-5xl px-4 py-8">
		<UPageCard
			title="Mis partituras"
			description="Gestiona tus partituras, configura su visibilidad y compártelas."
		>
		<div class="flex flex-wrap items-center justify-between gap-2">
				<UInput v-if="partitures.length > 1 || search" v-model="search" type="search" class="min-w-0 flex-1" icon="i-lucide-search" placeholder="Buscar partituras" aria-label="Buscar partituras" />
				<UButton color="primary" icon="i-lucide-plus" :loading="isCreating" @click="createPartiture">
					Crear partitura
				</UButton>
			</div>

		<div v-if="isLoading" class="space-y-3">
			<USkeleton class="h-20 w-full rounded-md" />
			<USkeleton class="h-20 w-full rounded-md" />
			<USkeleton class="h-20 w-full rounded-md" />
		</div>

		<div v-else class="grid gap-3 md:hidden">
				<div
					v-if="filteredPartitures.length === 0"
					class="rounded-md border border-dashed border-slate-200 px-4 py-8 text-center text-slate-500"
				>
					{{ search ? 'Sin resultados. Prueba con otro nombre.' : 'No tienes partituras todavía.' }}
				</div>
				<article
					v-for="partiture in filteredPartitures"
					:key="partiture.id"
					class="cursor-pointer rounded-md border border-slate-200 bg-white p-3 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
					role="link"
					tabindex="0"
					:aria-label="`Abrir partitura ${partiture.name}`"
					@click="openPartiture(partiture.id)"
					@keydown.enter.self.prevent="openPartiture(partiture.id)"
					@keydown.space.self.prevent="openPartiture(partiture.id)"
				>
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<h3 class="break-words text-base font-semibold leading-snug">{{ partiture.name }}</h3>
							<p class="mt-1 text-sm text-slate-500">
								{{ partiture.song?.[0]?.beat?.name || '-' }} · {{ partiture.bpm }} BPM
							</p>
						</div>
						<span class="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
							{{ visibilityLabel(partiture.visibility) }}
						</span>
					</div>

					<div class="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
						<span class="text-sm text-slate-500">
							{{ partiture.page_count ?? 0 }} {{ (partiture.page_count ?? 0) === 1 ? 'página' : 'páginas' }}
						</span>
						<div class="flex gap-1" @click.stop>
							<UTooltip text="Ver partitura">
								<UButton
									color="neutral"
									variant="ghost"
									square
									size="lg"
									icon="i-lucide-eye"
									aria-label="Ver partitura"
									:to="{ name: 'Canvas', query: { id: partiture.id } }"
								/>
							</UTooltip>
							<UTooltip text="Configurar compartición">
								<UButton
									color="neutral"
									variant="ghost"
									square
									size="lg"
									icon="i-lucide-share-2"
									aria-label="Configurar compartición"
									@click="openShareModal(partiture)"
								/>
							</UTooltip>
							<UTooltip text="Eliminar partitura">
								<UButton
									color="error"
									variant="ghost"
									square
									size="lg"
									icon="i-lucide-trash-2"
									aria-label="Eliminar partitura"
									@click="deletePartiture(partiture.id)"
								/>
							</UTooltip>
						</div>
					</div>
				</article>
			</div>

			<div v-if="isLoading" class="hidden space-y-3 md:block">
			<USkeleton class="h-10 w-full rounded-md" />
			<USkeleton class="h-10 w-full rounded-md" />
			<USkeleton class="h-10 w-full rounded-md" />
		</div>

		<div v-else class="hidden overflow-x-auto md:block">
				<table class="w-full table-fixed border-collapse text-left">
					<colgroup>
						<col>
						<col class="w-28">
						<col class="w-20">
						<col class="w-24">
						<col class="w-32">
						<col class="w-36">
					</colgroup>
					<thead>
						<tr class="border-b border-slate-200">
							<th class="py-2">Nombre</th>
							<th class="py-2">Ritmo</th>
							<th class="py-2">BPM</th>
							<th class="py-2">Páginas</th>
							<th class="py-2">Visibilidad</th>
							<th class="py-2 text-right">Acciones</th>
						</tr>
					</thead>
					<tbody>
						<tr v-if="filteredPartitures.length === 0">
							<td colspan="6" class="py-8 text-center text-slate-500">
								{{ search ? 'Sin resultados. Prueba con otro nombre.' : 'No tienes partituras todavía.' }}
							</td>
						</tr>
						<tr
							v-for="partiture in filteredPartitures"
							:key="partiture.id"
							class="cursor-pointer border-b border-slate-100 transition-colors hover:bg-slate-50 focus-within:bg-slate-50"
							tabindex="0"
							:aria-label="`Abrir partitura ${partiture.name}`"
							@click="openPartiture(partiture.id)"
							@keydown.enter.self.prevent="openPartiture(partiture.id)"
							@keydown.space.self.prevent="openPartiture(partiture.id)"
						>
							<td class="truncate py-2 pr-4">{{ partiture.name }}</td>
							<td class="py-2">{{ partiture.song?.[0]?.beat?.name || '-' }}</td>
							<td class="py-2">{{ partiture.bpm }}</td>
							<td class="py-2">{{ partiture.page_count ?? 0 }}</td>
							<td class="py-2">{{ visibilityLabel(partiture.visibility) }}</td>
							<td class="py-2">
								<div class="flex justify-end gap-2" @click.stop>
									<UTooltip text="Ver partitura">
										<UButton
											color="neutral"
											variant="ghost"
											square
											icon="i-lucide-eye"
											aria-label="Ver partitura"
											:to="{ name: 'Canvas', query: { id: partiture.id } }"
										/>
									</UTooltip>
									<UTooltip text="Configurar compartición">
										<UButton
											color="neutral"
											variant="ghost"
											square
											icon="i-lucide-share-2"
											aria-label="Configurar compartición"
											@click="openShareModal(partiture)"
										/>
									</UTooltip>
									<UTooltip text="Eliminar partitura">
										<UButton
											color="error"
											variant="ghost"
											square
											icon="i-lucide-trash-2"
											aria-label="Eliminar partitura"
											@click="deletePartiture(partiture.id)"
										/>
									</UTooltip>
								</div>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</UPageCard>

		<UModal
			v-model:open="showDeleteModal"
			title="Eliminar partitura"
			description="Confirma si quieres eliminar esta partitura."
		>
			<template #body>
				<div class="grid gap-3">
					<p>¿Estás seguro que quieres eliminar esta partitura?</p>
					<div class="flex justify-end gap-2">
						<UButton
							color="neutral"
							variant="ghost"
							@click="() => { showDeleteModal = false }"
						>Cancelar</UButton>
						<UButton
							color="error"
							@click="confirmDeletePartiture"
						>Eliminar</UButton>
					</div>
				</div>
			</template>
		</UModal>

		<UModal
			v-model:open="showShareModal"
			title="Compartir partitura"
			description="Configura si esta partitura es privada, pública o protegida por contraseña."
			:ui="{ content: 'sm:max-w-md' }"
		>
			<template #body>
				<div class="grid w-full gap-3">
					<UFormField label="Visibilidad" class="w-full">
						<USelectMenu
							v-model="shareVisibility"
							class="w-full"
							:items="visibilityOptions"
							value-key="value"
							label-key="label"
						/>
					</UFormField>

					<UFormField v-if="shareVisibility === 'password'" label="Contraseña" required class="w-full">
						<UInput
							v-model="sharePassword"
							type="password"
							placeholder="Introduce contraseña"
							class="w-full"
						/>
					</UFormField>

					<div class="flex justify-end gap-2">
						<UButton color="neutral" variant="ghost" @click="closeShareModal">Cancelar</UButton>
						<UButton color="primary" :loading="isSavingShare" @click="saveShareSettings">Guardar</UButton>
					</div>
				</div>
			</template>
		</UModal>
	</div>
</template>

<script lang="ts" setup>
type Visibility = 'private' | 'public' | 'password' | null

interface PartitureRow {
	id: string
	name: string
	bpm: number
	song?: any[]
	page_count?: number
	visibility: Visibility
	user_created?: string | null
}

const { deleteItems } = useDirectusItems()
const toast = useToast()

const visibilityOptions = [
	{ label: 'Privada', value: 'private' },
	{ label: 'Pública', value: 'public' },
	{ label: 'Con contraseña', value: 'password' }
]

definePageMeta({
	name: 'ListPartituresPage',
	middleware: 'auth'
})

const partitures = ref<PartitureRow[]>([])
const search = shallowRef('')
const filteredPartitures = computed(() => {
	const query = search.value.trim().toLocaleLowerCase('es')
	return partitures.value.filter(item => item.name.toLocaleLowerCase('es').includes(query))
})

const isLoading = ref(true)
const isCreating = ref(false)
const showDeleteModal = ref(false)
const selectedPartitureId = ref<string | null>(null)
const showShareModal = ref(false)
const selectedSharePartitureId = ref<string | null>(null)
const shareVisibility = ref<'private' | 'public' | 'password'>('private')
const sharePassword = ref('')
const isSavingShare = ref(false)

async function openPartiture(id: string) {
	await navigateTo({ name: 'Canvas', query: { id } })
}

async function createPartiture() {
	if (isCreating.value) return

	isCreating.value = true

	try {
		await navigateTo({ name: 'Canvas' })
	} finally {
		isCreating.value = false
	}
}

async function deletePartiture(id: string) {
	selectedPartitureId.value = id
	showDeleteModal.value = true
}

function visibilityLabel(visibility: Visibility) {
	switch (visibility) {
		case 'private':
			return 'Privada'
		case 'password':
			return 'Con contraseña'
		case 'public':
			return 'Pública'
		default:
			return 'Pública'
	}
}

function openShareModal(partiture: PartitureRow) {
	selectedSharePartitureId.value = partiture.id
	shareVisibility.value = partiture.visibility ?? 'public'
	sharePassword.value = ''
	showShareModal.value = true
}

function closeShareModal() {
	showShareModal.value = false
	selectedSharePartitureId.value = null
	sharePassword.value = ''
}

async function saveShareSettings() {
	if (!selectedSharePartitureId.value || isSavingShare.value) {
		return
	}

	if (shareVisibility.value === 'password' && !sharePassword.value.trim()) {
		toast.add({
			title: 'Falta la contraseña',
			description: 'Para esta visibilidad necesitas definir una contraseña.',
			color: 'warning'
		})
		return
	}

	isSavingShare.value = true

	try {
		await $fetch(`/api/partitures/${selectedSharePartitureId.value}/share`, {
			method: 'POST',
			body: {
				visibility: shareVisibility.value,
				password: sharePassword.value
			}
		})

		toast.add({
			title: 'Compartición actualizada',
			description: `La partitura ahora está en modo ${visibilityLabel(shareVisibility.value)}.`,
			color: 'primary'
		})

		closeShareModal()
		await refresh()
	} catch {
		toast.add({
			title: 'No se pudo actualizar la compartición',
			color: 'error'
		})
	} finally {
		isSavingShare.value = false
	}
}

async function confirmDeletePartiture() {
	if (!selectedPartitureId.value) {
		return
	}

	await deleteItems({ collection: 'partiture', items: [selectedPartitureId.value] })
	selectedPartitureId.value = null
	showDeleteModal.value = false
	await refresh()
}

async function refresh() {
	isLoading.value = true

	try {
		const temp = await $fetch<PartitureRow[]>('/api/partitures')

		if (!temp || temp.length === 0) {
			partitures.value = []
			return
		}

		partitures.value = [...temp]
	} finally {
		isLoading.value = false
	}
}

onMounted(async () => {
	await refresh()
})
</script>

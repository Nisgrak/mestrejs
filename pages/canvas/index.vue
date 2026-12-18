<template>
	<div
		class="overflow-x-clip"
		:aria-busy="isLoadingPartiture ? 'true' : undefined"
	>
		<div
			v-if="accessError"
			class="mx-auto w-full max-w-3xl px-4 py-10 md:px-8"
		>
			<UError
				:error="accessError"
				:clear="false"
			>
				<template #links>
					<UButton
						color="primary"
						@click="goToCanvasHome"
					>Ir al canvas</UButton>
				</template>
			</UError>
		</div>

		<template v-else>
			<div class="screen-only">
				<div
					v-if="isLoadingPartiture"
					class="fixed inset-0 z-50 flex items-center justify-center bg-white/90 px-4 backdrop-blur-sm"
					role="status"
					aria-live="polite"
				>
					<div
						class="grid justify-items-center gap-3 rounded-xl border border-default bg-white px-6 py-5 text-center shadow-xl">
						<UIcon
							name="i-lucide-loader-circle"
							class="h-8 w-8 animate-spin text-primary"
						/>
						<div class="grid gap-1">
							<p class="text-sm font-semibold text-gray-900">Cargando partitura</p>
							<p class="text-xs text-gray-500">Preparando el ritmo y la composición...</p>
						</div>
					</div>
				</div>

				<div
					class="sticky top-0 z-[45] min-h-[49px] border-b border-default bg-white shadow-sm md:min-h-[59px]"
				>
					<!-- Desktop toolbar -->
					<div
						class="w-full items-center justify-center gap-2 px-5 py-2"
						:class="isMobileLandscape ? 'hidden' : 'hidden md:flex'"
					>
						<!-- Playback controls -->
						<div class="flex items-center gap-1">
							<UTooltip :text="playing ? 'Pausar reproducción' : 'Reproducir canción'">
								<UButton
									color="primary"
									size="sm"
									class="h-9"
									:disabled="displaySections.length === 0"
									:icon="playing ? 'i-lucide-square' : 'i-lucide-play'"
									@click="playing ? pause() : play()"
									:aria-label="playing ? 'Pausar reproducción' : 'Reproducir canción'"
								/>
							</UTooltip>
							<UTooltip :text="songStore.repeat ? 'Desactivar repeticion' : 'Activar repeticion'">
								<UButton
									:color="songStore.repeat ? 'primary' : 'neutral'"
									size="sm"
									class="h-9"
									variant="outline"
									icon="i-lucide-repeat"
									@click="songStore.repeat = !songStore.repeat"
									:aria-label="songStore.repeat ? 'Desactivar repeticion' : 'Activar repeticion'"
								/>
							</UTooltip>
							<UTooltip :text="songStore.showNote ? 'Ocultar notas' : 'Mostrar notas'">
								<UButton
									:color="songStore.showNote ? 'primary' : 'neutral'"
									size="sm"
									class="h-9"
									variant="outline"
									icon="i-lucide-hash"
									@click="songStore.showNote = !songStore.showNote"
									:aria-label="songStore.showNote ? 'Ocultar notas' : 'Mostrar notas'"
								/>
							</UTooltip>
							<UTooltip :text="songStore.horizontalView ? 'Vista vertical' : 'Vista horizontal'">
								<UButton
									:color="songStore.horizontalView ? 'primary' : 'neutral'"
									size="sm"
									class="h-9"
									variant="outline"
									icon="i-lucide-layout-grid"
									@click="songStore.horizontalView = !songStore.horizontalView"
									:aria-label="songStore.horizontalView ? 'Vista vertical' : 'Vista horizontal'"
								/>
							</UTooltip>
						</div>

						<div class="h-6 w-px bg-default" />

						<!-- Name + BPM -->
						<div class="flex items-center gap-1.5">
							<UInput
								v-model="songStore.name"
								size="sm"
								:ui="{ base: 'h-9' }"
								class="w-56"
								placeholder="Partitura"
							/>
							<UInput
								v-model="songStore.bpm"
								size="sm"
								:ui="{ base: 'h-9 text-center' }"
								class="w-20"
								placeholder="BPM"
								type="number"
							/>
						</div>

						<div class="h-6 w-px bg-default" />

						<!-- Save -->
						<CanvasSyncStatus :status="draftSyncStatus" />
						<UTooltip :text="saveTooltip">
							<UButton
								size="sm"
								class="h-9"
								:color="hasUnsavedChanges ? 'warning' : 'neutral'"
								:variant="hasUnsavedChanges ? 'solid' : 'ghost'"
								icon="i-lucide-save"
								@click="saveSong(true)"
								aria-label="Guardar canción"
							>Guardar</UButton>
						</UTooltip>

						<div class="h-6 w-px bg-default" />

						<!-- Share -->
						<div class="flex items-center gap-1">
							<UTooltip v-show="currentPartitureId" text="Compartir enlace">
								<UButton
									size="sm"
									class="h-9"
									icon="i-lucide-link"
									variant="ghost"
									@click="shareLink"
									aria-label="Compartir enlace"
								/>
							</UTooltip>
							<UTooltip
								v-if="canManageCurrentPartiture && currentPartitureId"
								text="Configurar visibilidad"
							>
								<UButton
									size="sm"
									class="h-9"
									icon="i-lucide-share-2"
									variant="ghost"
									@click="openPartitureShareModal"
									aria-label="Configurar visibilidad"
								/>
							</UTooltip>
						</div>

						<div class="h-6 w-px bg-default" />

						<!-- More actions -->
						<UDropdownMenu
							v-model:open="showMoreActions"
							:items="[
								{ label: 'Nueva partitura', icon: 'i-lucide-file-plus', onSelect: () => { showMoreActions = false; startNewPartiture() } },
								{ label: 'Borrar notas', icon: 'i-lucide-eraser', onSelect: () => { showMoreActions = false; clearNotes() } },
								{ label: 'Insertar canción', icon: 'i-lucide-code', onSelect: () => { showMoreActions = false; insert() } },
								{ label: 'Imprimir PDF', icon: 'i-lucide-printer', onSelect: () => { showMoreActions = false; printCompositionPdf() } },
								{ label: 'Descargar MP3', icon: 'i-lucide-download', disabled: songStore.arrangement.length === 0 || isExporting, onSelect: () => { showMoreActions = false; downloadCompositionMp3() } },
								{ label: 'Ajustes', icon: 'i-lucide-settings', onSelect: () => { showMoreActions = false; showSettingsModal = true } }
							]"
						>
							<UButton
								size="sm"
								class="h-9"
								icon="i-lucide-chevron-down"
								variant="ghost"
								trailing
								aria-label="Más opciones"
							>Más opciones</UButton>
						</UDropdownMenu>
					</div>

					<!-- Mobile landscape toolbar -->
					<div
						v-if="isMobileLandscape"
						class="flex w-full items-center flex-nowrap gap-1 overflow-x-auto bg-white px-2 py-1.5"
					>
						<UTooltip :text="mobileSidePanelOpen ? 'Cerrar panel lateral' : 'Abrir panel lateral'">
							<UButton
								:color="mobileSidePanelOpen ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								:variant="mobileSidePanelOpen ? 'solid' : 'outline'"
								icon="i-lucide-panel-left"
								@click="toggleMobileSidePanel"
								:aria-label="mobileSidePanelOpen ? 'Cerrar panel lateral' : 'Abrir panel lateral'"
							>Panel</UButton>
						</UTooltip>
						<UTooltip :text="playing ? 'Pausar reproducción' : 'Reproducir canción'">
							<UButton
								color="primary"
								size="sm"
								class="h-8 shrink-0"
								:disabled="displaySections.length === 0"
								:icon="playing ? 'i-lucide-square' : 'i-lucide-play'"
								@click="playing ? pause() : play()"
								:aria-label="playing ? 'Pausar reproducción' : 'Reproducir canción'"
							/>
						</UTooltip>
						<UTooltip :text="songStore.repeat ? 'Desactivar repeticion' : 'Activar repeticion'">
							<UButton
								:color="songStore.repeat ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								variant="outline"
								icon="i-lucide-repeat"
								@click="songStore.repeat = !songStore.repeat"
								:aria-label="songStore.repeat ? 'Desactivar repeticion' : 'Activar repeticion'"
							/>
						</UTooltip>
						<UTooltip :text="songStore.showNote ? 'Ocultar notas' : 'Mostrar notas'">
							<UButton
								:color="songStore.showNote ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								variant="outline"
								icon="i-lucide-hash"
								@click="songStore.showNote = !songStore.showNote"
								:aria-label="songStore.showNote ? 'Ocultar notas' : 'Mostrar notas'"
							/>
						</UTooltip>
						<UInput
							v-model="songStore.name"
							size="sm"
							:ui="{ base: 'h-8' }"
							class="w-40 shrink-0"
							placeholder="Partitura"
						/>
						<UInput
							v-model="songStore.bpm"
							size="sm"
							:ui="{ base: 'h-8 text-center' }"
							class="w-16 shrink-0"
							placeholder="BPM"
							type="number"
						/>
						<CanvasSyncStatus :status="draftSyncStatus" />
						<UTooltip :text="saveTooltip">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								:color="hasUnsavedChanges ? 'warning' : 'neutral'"
								:variant="hasUnsavedChanges ? 'solid' : 'ghost'"
								icon="i-lucide-save"
								@click="saveSong(true)"
								aria-label="Guardar canción"
							>Guardar</UButton>
						</UTooltip>
						<UTooltip v-if="canManageCurrentPartiture && currentPartitureId" text="Compartir">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-share-2"
								variant="ghost"
								@click="openPartitureShareModal"
								aria-label="Compartir"
							/>
						</UTooltip>
						<UTooltip v-show="currentPartitureId" text="Compartir enlace">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-link"
								variant="ghost"
								@click="shareLink"
								aria-label="Compartir enlace"
							/>
						</UTooltip>
						<UTooltip text="Más acciones">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-ellipsis-vertical"
								variant="ghost"
								@click="showActionsSheet = true"
								aria-label="Más acciones"
							/>
						</UTooltip>
					</div>

					<!-- Mobile portrait toolbar -->
					<div
						v-if="isMobileViewport && !isMobileLandscape"
						class="flex w-full items-center gap-2 bg-white px-2 py-1.5"
					>
						<UTooltip :text="playing ? 'Pausar reproducción' : 'Reproducir canción'">
							<UButton
								color="primary"
								size="sm"
								class="h-8 shrink-0"
								:disabled="displaySections.length === 0"
								:icon="playing ? 'i-lucide-square' : 'i-lucide-play'"
								@click="playing ? pause() : play()"
								:aria-label="playing ? 'Pausar reproducción' : 'Reproducir canción'"
							/>
						</UTooltip>
						<UTooltip :text="songStore.repeat ? 'Desactivar repeticion' : 'Activar repeticion'">
							<UButton
								:color="songStore.repeat ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								variant="outline"
								icon="i-lucide-repeat"
								@click="songStore.repeat = !songStore.repeat"
								:aria-label="songStore.repeat ? 'Desactivar repeticion' : 'Activar repeticion'"
							/>
						</UTooltip>
						<UTooltip :text="songStore.showNote ? 'Ocultar notas' : 'Mostrar notas'">
							<UButton
								:color="songStore.showNote ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								variant="outline"
								icon="i-lucide-hash"
								@click="songStore.showNote = !songStore.showNote"
								:aria-label="songStore.showNote ? 'Ocultar notas' : 'Mostrar notas'"
							/>
						</UTooltip>
						<div class="flex-1" />
						<CanvasSyncStatus :status="draftSyncStatus" />
						<UTooltip :text="saveTooltip">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								:color="hasUnsavedChanges ? 'warning' : 'neutral'"
								:variant="hasUnsavedChanges ? 'solid' : 'ghost'"
								icon="i-lucide-save"
								@click="saveSong(true)"
								aria-label="Guardar canción"
							>Guardar</UButton>
						</UTooltip>
						<UTooltip v-if="canManageCurrentPartiture && currentPartitureId" text="Compartir">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-share-2"
								variant="ghost"
								@click="openPartitureShareModal"
								aria-label="Compartir"
							/>
						</UTooltip>
						<UTooltip v-show="currentPartitureId" text="Compartir enlace">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-link"
								variant="ghost"
								@click="shareLink"
								aria-label="Compartir enlace"
							/>
						</UTooltip>
						<UTooltip text="Más acciones">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-ellipsis-vertical"
								variant="ghost"
								@click="showActionsSheet = true"
								aria-label="Más acciones"
							/>
						</UTooltip>
					</div>
				</div>

				<div
					v-if="audioDebugEnabled"
					class="fixed bottom-3 right-3 z-[80] max-h-80 w-[min(92vw,30rem)] overflow-hidden rounded-lg border border-slate-300 bg-white/95 text-xs shadow-xl backdrop-blur"
				>
					<div class="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
						<p class="font-semibold text-slate-800">Audio debug</p>
						<div class="flex items-center gap-1">
							<UButton
								size="xs"
								variant="ghost"
								:disabled="audioDebugEntries.length === 0"
								@click="copyAudioDebugEntries"
							>
								Copiar
							</UButton>
							<UButton
								size="xs"
								variant="ghost"
								@click="audioDebugEntries = []"
							>
								Limpiar
							</UButton>
						</div>
					</div>
					<div class="max-h-68 overflow-y-auto px-3 py-2">
						<div
							v-for="(entry, index) in audioDebugEntries"
							:key="`${entry.time}-${index}`"
							class="border-b border-slate-100 py-1 last:border-b-0"
						>
							<p class="font-mono text-[11px] text-slate-500">{{ entry.time }} · {{ entry.scope }}</p>
							<p class="text-slate-800">{{ entry.message }}</p>
							<pre
								v-if="entry.data"
								class="mt-1 max-h-24 overflow-auto whitespace-pre-wrap rounded bg-slate-100 p-1 font-mono text-[10px] text-slate-700"
							>{{ formatAudioDebugData(entry.data) }}</pre>
						</div>
						<p
							v-if="audioDebugEntries.length === 0"
							class="text-slate-500"
						>
							Sin eventos todavía.
						</p>
					</div>
				</div>

				<div
					v-if="isMobileLandscape && mobileSidePanelOpen"
					class="fixed inset-0 z-40 bg-black/30"
					@click="mobileSidePanelOpen = false"
				/>

				<div
					data-notes-scroll-root
					:class="effectiveHorizontalView ? 'w-full overflow-x-auto' : 'w-full'"
				>
					<div
						class="mt-2 grid w-full gap-3 p-3 pb-20 md:mt-3 md:grid-cols-[320px_minmax(0,1fr)] md:gap-4 md:p-8 md:pb-8">
						<aside
							v-show="!isMobileViewport || isMobileLandscape || mobileActivePanel !== 'editor'"
							class="rounded-lg border border-default bg-white p-4"
							:class="isMobileLandscape
								? [
									'fixed inset-y-0 left-0 z-50 w-[20rem] overflow-y-auto rounded-none border-y-0 border-l-0 shadow-xl transition-transform duration-200',
									mobileSidePanelOpen ? 'translate-x-0' : '-translate-x-full'
								]
								: ''"
						>
							<div
								v-if="isMobileLandscape"
								class="sticky top-0 z-10 -mx-4 mb-4 border-b border-default bg-white px-4 py-2"
							>
								<div class="flex items-center gap-2">
									<UButton
										:variant="mobileSidePanelTab === 'library' ? 'solid' : 'outline'"
										:color="mobileSidePanelTab === 'library' ? 'primary' : 'neutral'"
										size="sm"
										class="flex-1"
										@click="mobileSidePanelTab = 'library'"
									>
										<span class="inline-flex items-center gap-1">
											<UIcon
												name="i-lucide-library"
												class="h-4 w-4"
											/>
											<span>Secciones</span>
											<UBadge
												size="xs"
												variant="soft"
												color="neutral"
											>{{ songStore.sectionLibrary.length }}</UBadge>
										</span>
									</UButton>
									<UButton
										:variant="mobileSidePanelTab === 'composition' ? 'solid' : 'outline'"
										:color="mobileSidePanelTab === 'composition' ? 'primary' : 'neutral'"
										size="sm"
										class="flex-1"
										@click="mobileSidePanelTab = 'composition'"
									>
										<span class="inline-flex items-center gap-1">
											<UIcon
												name="i-lucide-list-music"
												class="h-4 w-4"
											/>
											<span>Composición</span>
											<UBadge
												size="xs"
												variant="soft"
												color="neutral"
											>{{ songStore.arrangement.length }}</UBadge>
										</span>
									</UButton>
								</div>
							</div>
							<div
								v-show="!isMobileViewport || activeSidebarPanel === 'library'"
								class="mb-4"
							>
								<div class="mb-3 flex items-center justify-between gap-2">
									<h3 class="text-sm font-semibold text-gray-600">Secciones</h3>
									<div class="flex items-center gap-2">
										<UBadge
											color="neutral"
											variant="subtle"
										>{{ songStore.sectionLibrary.length }}</UBadge>
										<UTooltip text="Añadir sección">
											<UButton
												size="xs"
												variant="outline"
												icon="i-lucide-folder-plus"
												aria-label="Añadir sección"
												@click="addSection()"
											/>
										</UTooltip>
									</div>
								</div>

								<div
									ref="sectionLibraryRef"
									class="grid gap-2"
								>
									<div
										v-for="(section, index) in songStore.sectionLibrary"
										:key="section.id"
										class="flex min-w-0 items-start gap-2 rounded-md border p-2 transition-colors cursor-pointer"
										:class="selectedSectionId === section.id ? 'border-primary bg-primary-50' : 'border-default bg-white hover:bg-slate-50'"
										@click="selectSectionFromLibrary(section.id)"
									>
										<UTooltip text="Reordenar sección">
											<span
												class="section-library-handle inline-flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded border border-default text-gray-400"
												aria-label="Reordenar sección"
												@click.stop
											>
												<UIcon
													name="i-lucide-grip-vertical"
													class="h-3.5 w-3.5"
												/>
											</span>
										</UTooltip>
										<div class="flex min-w-0 flex-1 items-start gap-2 overflow-hidden">
											<p class="min-w-0 flex-1 break-words text-sm font-medium leading-snug [overflow-wrap:anywhere]">{{ section.name }}</p>
											<UBadge
												color="neutral"
												variant="soft"
												size="xs"
												class="shrink-0"
											>{{ getSectionUsageLabel(section.id) }}</UBadge>
										</div>
										<UDropdownMenu
											:items="[
												{ label: 'Añadir a composición', icon: 'i-lucide-list-plus', onSelect: () => appendSectionToArrangementFromLibrary(section.id, 1) },
												{ label: 'Duplicar', icon: 'i-lucide-copy', onSelect: () => duplicateLibrarySection(index) },
												{ label: 'Borrar', icon: 'i-lucide-trash-2', color: 'error', disabled: !canRemoveSection(section.id), onSelect: () => removeLibrarySection(index) }
											]"
											:disabled="false"
										>
											<UButton
												size="xs"
												variant="ghost"
												icon="i-lucide-ellipsis-vertical"
												aria-label="Más acciones"
												@click.stop
											/>
										</UDropdownMenu>
									</div>
									<p
										v-if="songStore.sectionLibrary.length === 0"
										class="rounded-md border border-dashed border-default p-3 text-sm text-gray-500"
									>
										No hay secciones. Usa el botón de añadir para crear la primera.
									</p>
								</div>
							</div>

							<div
								v-if="!isMobileViewport"
								class="h-px bg-default"
							/>

							<div
								v-show="!isMobileViewport || activeSidebarPanel === 'composition'"
								:class="isMobileViewport ? '' : 'mt-4'"
							>
								<h3 class="mb-3 text-sm font-semibold text-gray-600">Composición</h3>
								<div class="mb-3 grid gap-2">
									<USelectMenu
										v-model="composeSectionId"
										:items="composeSectionOptions"
										value-key="value"
										label-key="label"
										class="min-w-0"
										:ui="{
											base: 'h-auto min-h-8 min-w-0 items-start text-left',
											value: '!whitespace-normal !overflow-visible !text-clip break-words [overflow-wrap:anywhere] leading-snug text-left',
											content: 'max-w-[calc(100vw-2rem)]',
											item: 'h-auto items-start',
											itemWrapper: 'min-w-0',
											itemLabel: '!whitespace-normal !overflow-visible !text-clip break-words [overflow-wrap:anywhere] leading-snug'
										}"
										placeholder="Selecciona una sección"
										searchable
										:disabled="songStore.sectionLibrary.length === 0"
									/>
									<div class="flex gap-2">
										<UInput
											v-model.number="composeRepeats"
											type="number"
											min="1"
											:max="MAX_ARRANGEMENT_ITEM_REPEATS"
											class="w-32 shrink-0"
											icon="i-lucide-repeat-2"
											:ui="{ base: 'pl-9 text-center tabular-nums' }"
											placeholder="Reps"
											aria-label="Repeticiones del bloque"
										/>
										<UButton
											color="primary"
											class="flex-1"
											:disabled="songStore.sectionLibrary.length === 0"
											@click="appendSelectedSectionToArrangement"
										>
											Añadir bloque
										</UButton>
									</div>
									<p
										v-if="songStore.sectionLibrary.length === 0"
										class="text-xs text-gray-500"
									>
										Crea secciones en la biblioteca para poder componer.
									</p>
								</div>
								<div
									ref="compositionRef"
									class="grid gap-2"
								>
									<div
										v-for="(item, index) in songStore.arrangement"
										:key="item.id"
										class="flex min-w-0 flex-wrap items-center gap-2 rounded-md border px-3 py-2"
										:class="item.id === activeArrangementItemId ? 'border-primary bg-primary-50' : item.id === selectedArrangementItemId ? 'border-slate-400 bg-slate-50' : 'border-default bg-white'"
										:data-arrangement-id="item.id"
										@click="selectArrangementItem(item.id)"
									>
										<UTooltip text="Mover bloque">
											<span
												class="arrangement-handle inline-flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded border border-default text-gray-400"
												aria-label="Mover bloque"
												@click.stop
											>
												<UIcon
													name="i-lucide-grip-vertical"
													class="h-3.5 w-3.5"
												/>
											</span>
										</UTooltip>
										<USelectMenu
											:model-value="item.sectionId"
											:items="arrangementSectionOptions"
											value-key="value"
											label-key="label"
											class="min-w-0 flex-1 basis-40"
											:ui="{
												base: 'h-auto min-h-8 min-w-0 items-start text-left',
												value: '!whitespace-normal !overflow-visible !text-clip break-words [overflow-wrap:anywhere] leading-snug text-left',
												content: 'max-w-[calc(100vw-2rem)]',
												item: 'h-auto items-start',
												itemWrapper: 'min-w-0',
												itemLabel: '!whitespace-normal !overflow-visible !text-clip break-words [overflow-wrap:anywhere] leading-snug'
											}"
											searchable
											@click.stop
											@update:model-value="setArrangementSection(index, $event)"
										/>
										<UInput
											v-model.number="item.repeats"
											type="number"
											min="1"
											:max="MAX_ARRANGEMENT_ITEM_REPEATS"
											class="w-32 shrink-0"
											icon="i-lucide-repeat-2"
											:ui="{ base: 'pl-9 text-center tabular-nums' }"
											placeholder="Reps"
											aria-label="Repeticiones del bloque"
											@click.stop
											@update:model-value="normalizeRepeats(index)"
										/>
										<UButton
											icon="i-lucide-copy"
											variant="ghost"
											color="neutral"
											@click.stop="duplicateArrangementItem(index)"
											aria-label="Duplicar bloque"
										/>
										<UButton
											icon="i-lucide-trash-2"
											variant="ghost"
											color="error"
											:disabled="songStore.arrangement.length <= 1"
											@click.stop="removeArrangementItem(index)"
											aria-label="Borrar bloque"
										/>
									</div>
									<p
										v-if="songStore.arrangement.length === 0"
										class="rounded-md border border-dashed border-default p-3 text-sm text-gray-500"
									>
										No hay bloques en la composición.
									</p>
								</div>
							</div>
						</aside>

						<div
							v-show="!isMobileViewport || isMobileLandscape || mobileActivePanel === 'editor'"
							class="md:min-w-0"
						>
							<p
								v-if="!selectedSection"
								class="rounded-lg border border-dashed border-default bg-white p-4 text-sm text-gray-500"
							>
								Selecciona una sección de la biblioteca para empezar a editar.
							</p>
							<SongSection
								v-for="(section, index) in songStore.sectionLibrary"
								:key="section.id"
								v-show="selectedSectionId === section.id"
								:ref="sectionsRefs.set"
								:section="section"
								:horizontal-view="effectiveHorizontalView"
								:sync-notes-scroll="shouldSyncNotesScroll"
								@update:section="updateLibrarySection(index, $event)"
							/>
						</div>
					</div>
				</div>

				<!-- Mobile portrait bottom navigation -->
				<nav
					v-if="isMobileViewport && !isMobileLandscape"
					class="fixed bottom-0 inset-x-0 z-40 border-t border-default bg-white"
					style="padding-bottom: env(safe-area-inset-bottom, 0px)"
				>
					<div class="grid grid-cols-3 h-14">
						<button
							class="relative flex flex-col items-center justify-center gap-0.5 transition-colors"
							:class="mobileActivePanel === 'library' ? 'text-primary' : 'text-gray-500'"
							@click="mobileActivePanel = 'library'"
						>
							<UIcon
								name="i-lucide-library"
								class="h-5 w-5"
							/>
							<span class="text-[10px] font-medium">Secciones</span>
							<UBadge
								v-if="songStore.sectionLibrary.length > 0"
								size="xs"
								color="primary"
								variant="soft"
								class="absolute top-1.5 right-1/4 pointer-events-none"
							>{{ songStore.sectionLibrary.length }}</UBadge>
						</button>
						<button
							class="relative flex flex-col items-center justify-center gap-0.5 transition-colors"
							:class="mobileActivePanel === 'composition' ? 'text-primary' : 'text-gray-500'"
							@click="mobileActivePanel = 'composition'"
						>
							<UIcon
								name="i-lucide-list-music"
								class="h-5 w-5"
							/>
							<span class="text-[10px] font-medium">Composición</span>
							<UBadge
								v-if="songStore.arrangement.length > 0"
								size="xs"
								color="primary"
								variant="soft"
								class="absolute top-1.5 right-1/4 pointer-events-none"
							>{{ songStore.arrangement.length }}</UBadge>
						</button>
						<button
							class="relative flex flex-col items-center justify-center gap-0.5 transition-colors"
							:class="mobileActivePanel === 'editor' ? 'text-primary' : 'text-gray-500'"
							@click="mobileActivePanel = 'editor'"
						>
							<UIcon
								name="i-lucide-music"
								class="h-5 w-5"
							/>
							<span class="text-[10px] font-medium">Editor</span>
							<UBadge
								v-if="selectedSectionInstrumentsCount > 0"
								size="xs"
								color="primary"
								variant="soft"
								class="absolute top-1.5 right-1/4 pointer-events-none"
							>{{ selectedSectionInstrumentsCount }}</UBadge>
						</button>
					</div>
				</nav>

				<!-- Mobile actions sheet -->
				<USlideover
					v-model:open="showActionsSheet"
					title="Acciones"
					description="Acciones disponibles para esta partitura"
					side="bottom"
				>
					<template #body>
						<div class="grid gap-4">
							<div class="grid gap-3">
								<UFormField label="Nombre">
									<UInput
										v-model="songStore.name"
										placeholder="Partitura"
										class="w-full"
									/>
								</UFormField>
								<UFormField label="BPM">
									<UInput
										v-model.number="songStore.bpm"
										type="number"
										placeholder="BPM"
										class="w-full"
									/>
								</UFormField>
							</div>
							<div class="h-px bg-default" />
							<div class="grid gap-1">
								<UButton
									variant="ghost"
									icon="i-lucide-file-plus"
									@click="showActionsSheet = false; startNewPartiture()"
								>Nueva partitura</UButton>
								<UButton
									v-if="canManageCurrentPartiture && currentPartitureId"
									variant="ghost"
									icon="i-lucide-share-2"
									@click="showActionsSheet = false; openPartitureShareModal()"
								>Compartir</UButton>
								<UButton
									variant="ghost"
									icon="i-lucide-eraser"
									@click="showActionsSheet = false; clearNotes()"
								>Borrar notas</UButton>
								<UButton
									variant="ghost"
									icon="i-lucide-code"
									@click="showActionsSheet = false; insert()"
								>Insertar canción</UButton>
								<div class="h-px bg-default my-1" />
								<UButton
									variant="ghost"
									icon="i-lucide-printer"
									@click="showActionsSheet = false; printCompositionPdf()"
								>Imprimir PDF</UButton>
								<UButton
									variant="ghost"
									icon="i-lucide-download"
									:disabled="songStore.arrangement.length === 0 || isExporting"
									:loading="isExporting"
									@click="showActionsSheet = false; downloadCompositionMp3()"
								>Descargar MP3</UButton>
								<UButton
									variant="ghost"
									icon="i-lucide-settings"
									@click="showActionsSheet = false; showSettingsModal = true"
								>Ajustes</UButton>
							</div>
						</div>
					</template>
				</USlideover>

				<UModal
					v-model:open="showSettingsModal"
					title="Ajustes"
					:description="songStore.user ? 'Preferencias de tu cuenta' : 'Preferencias guardadas en este navegador'"
					:ui="{ content: 'sm:max-w-sm' }"
				>
					<template #body>
						<div class="flex items-center gap-3">
							<span class="text-sm">Separación entre grupos</span>
							<USlider
								class="min-w-0 flex-1"
								v-model="songStore.noteSpacing"
								:min="0"
								:max="30"
								:step="1"
								aria-label="Separación entre grupos"
							/>
							<span class="w-10 text-right text-sm tabular-nums">{{ songStore.noteSpacing }}px</span>
						</div>
					</template>
				</UModal>

				<UModal
					v-model:open="showConfirmModal"
					:title="confirmDialogTitle"
					:description="confirmDialogMessage"
				>
					<template #body>
						<div class="grid gap-3">
							<p>{{ confirmDialogMessage }}</p>
							<div class="flex justify-end gap-2">
								<UButton
									color="neutral"
									variant="ghost"
									@click="resolveConfirm(false)"
								>Cancelar</UButton>
								<UButton
									color="primary"
									@click="resolveConfirm(true)"
								>Confirmar</UButton>
							</div>
						</div>
					</template>
				</UModal>

				<UModal
					v-model:open="showPartitureShareModal"
					title="Visibilidad de la partitura"
					description="Elige si esta partitura es privada, pública o con contraseña."
					:ui="{ content: 'sm:max-w-md' }"
				>
					<template #body>
						<div class="grid w-full gap-3">
							<UFormField
								label="Visibilidad"
								class="w-full"
							>
								<USelectMenu
									v-model="partitureShareVisibility"
									class="w-full"
									:items="partitureVisibilityOptions"
									value-key="value"
									label-key="label"
								/>
							</UFormField>

							<UFormField
								v-if="partitureShareVisibility === 'password'"
								label="Contraseña"
								required
								class="w-full"
							>
								<UInput
									v-model="partitureSharePassword"
									type="password"
									placeholder="Define la contraseña"
									class="w-full"
								/>
							</UFormField>

							<div class="flex justify-end gap-2">
								<UButton
									color="neutral"
									variant="ghost"
									@click="closePartitureShareModal"
								>Cancelar</UButton>
								<UButton
									color="primary"
									:loading="isSavingPartitureShare"
									@click="savePartitureShare"
								>Guardar</UButton>
							</div>
						</div>
					</template>
				</UModal>

				<UModal
					v-model:open="showPasswordModal"
					title="Partitura protegida"
					description="Introduce la contraseña para abrir esta partitura."
				>
					<template #body>
						<form
							class="grid gap-3"
							@submit.prevent="submitPasswordModal"
						>
							<UFormField
								label="Contraseña"
								required
							>
								<UInput
									v-model="passwordModalValue"
									type="password"
									placeholder="Introduce la contraseña"
									autofocus
								/>
							</UFormField>

							<UAlert
								v-if="passwordModalError"
								color="error"
								variant="soft"
								:title="passwordModalError"
							/>

							<div class="flex justify-end gap-2">
								<UButton
									color="neutral"
									variant="ghost"
									@click="cancelPasswordModal"
								>Cancelar</UButton>
								<UButton
									color="primary"
									type="submit"
								>Abrir</UButton>
							</div>
						</form>
					</template>
				</UModal>
			</div>

			<div class="print-only print-sheet">
				<header class="print-header">
					<div class="print-header-text">
						<h1>{{ songStore.name || 'Partitura' }}</h1>
						<p>BPM {{ songStore.bpm }} · {{ PRINT_BARS_PER_LINE }} compases por línea</p>
					</div>
					<div
						v-if="printQrDataUrl && printShareUrl"
						class="print-share"
					>
						<img
							:src="printQrDataUrl"
							alt="Código QR con el enlace a la composición"
							class="print-qr"
						>
						<p class="print-share-url">{{ printShareUrl }}</p>
					</div>
				</header>

				<section
					v-for="block in printableArrangement"
					:key="block.key"
					class="print-block"
				>
					<h2>{{ block.title }}</h2>

					<article
						v-for="instrument in block.section.instruments"
						:key="`${block.key}:${instrument.id}`"
						class="print-instrument"
					>
						<h3>{{ instrument.alias }}</h3>
						<div
							v-for="(line, lineIndex) in getPrintableInstrumentLines(instrument.noteLines, block.repeats)"
							:key="`${block.key}:${instrument.id}:line-${lineIndex}`"
							class="print-line"
							:style="{ gridTemplateColumns: `repeat(${line.length}, minmax(0, 1fr))` }"
						>
							<div
								v-for="(group, groupIndex) in line"
								:key="`${block.key}:${instrument.id}:line-${lineIndex}:group-${groupIndex}`"
								class="print-group"
							>
								<span
									v-for="(note, noteIndex) in group"
									:key="`${block.key}:${instrument.id}:line-${lineIndex}:group-${groupIndex}:note-${noteIndex}`"
									class="print-note"
								>
									{{ formatPrintableNote(instrument.type, note) }}
								</span>
							</div>
						</div>
					</article>
				</section>
			</div>
		</template>

	</div>
</template>

<script lang="ts" setup>
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { renderSVG as renderQrSvg } from 'uqr';
import { useTemplateRefsList } from '@vueuse/core';
import type { SongSection } from '#build/components';
import { dragAndDrop } from '@formkit/drag-and-drop/vue';
import type { Note, Section } from '@/stores/songStore';
import { buildCompositionFromLegacySong, MAX_ARRANGEMENT_ITEM_REPEATS, normalizeArrangementItemRepeats, normalizeCompositionData } from '@/utils/composition';
import { createId } from '@/utils/id';
import { useAudioExporter } from '@/composables/useAudioExporter';
import {
	assertCanRenderCompositionAudio,
	buildCompositionAudio,
	CompositionAudioRenderLimitError,
	getSectionDurationMs,
	normalizeCompositionAudioRepeats
} from '@/utils/compositionAudio';
import {
	configurePlaybackAudioSession,
	getAudioContextDiagnostics,
	getSharedAudioContext,
	unlockAudioContext
} from '@/utils/browserAudio';
import { emitAudioDebug, type AudioDebugEntry, isAudioDebugEnabled, onAudioDebug } from '@/utils/audioDebug';

type MobilePanel = 'library' | 'composition' | 'editor'
type MobileSidebarPanel = 'library' | 'composition'
type PlaybackBlock = {
	key: string
	arrangementItemId: string
	sectionId: string
	startMs: number
	endMs: number
}

definePageMeta({
	name: "Canvas"
})

let playing = ref(false);
let sectionsRefs = useTemplateRefsList<InstanceType<typeof SongSection>>()
type ShareVisibility = 'private' | 'public' | 'password'
const showSettingsModal = ref(false)
const showConfirmModal = ref(false)
const confirmDialogTitle = ref('Confirmar acción')
const confirmDialogMessage = ref('')
let confirmResolver: ((value: boolean) => void) | null = null
const showPartitureShareModal = ref(false)
const isSavingPartitureShare = ref(false)
const canManageCurrentPartiture = ref(false)
const partitureShareVisibility = ref<ShareVisibility>('public')
const partitureSharePassword = ref('')
const partitureVisibilityOptions = [
	{ label: 'Privada', value: 'private' },
	{ label: 'Pública', value: 'public' },
	{ label: 'Con contraseña', value: 'password' }
]
const showPasswordModal = ref(false)
const passwordModalValue = ref('')
const passwordModalError = ref('')
const isLoadingPartiture = ref((() => {
	const r = useRoute()
	return Boolean(r.params.id || r.query.id)
})())
let passwordModalResolver: ((value: string | null) => void) | null = null
const composeSectionId = ref('')
const composeRepeats = ref(1)
const { exportComposition, isExporting } = useAudioExporter()
const isMobileViewport = ref(false)
const isLandscapeOrientation = ref(false)
const mobileActivePanel = ref<MobilePanel>('library')
const mobileSidePanelOpen = ref(false)
const mobileSidePanelTab = ref<MobileSidebarPanel>('library')
const showActionsSheet = ref(false)
const showMoreActions = ref(false)
const selectedSectionId = ref('')
const selectedArrangementItemId = ref('')
const activeArrangementItemId = ref('')
const currentPartitureId = ref<string | undefined>(undefined)
let songStore = useSongStore()
const persistedSongSnapshot = ref('')
const loadedDateUpdated = ref<string | null>(null)
const shareDraftHash = ref<string | null>(null)
let shouldNotifyNewPartiture = false
let playbackAudioContext: AudioContext | null = null
let playbackSource: AudioBufferSourceNode | null = null
let playbackStartedAtSec = 0
let playbackDurationMs = 0
let playbackAnimationFrame = 0
let playbackRunId = 0
let playbackBlocks: PlaybackBlock[] = []
let activePlaybackBlockKey = ''
let playbackAudioBufferCacheKey = ''
let playbackAudioBufferCache: AudioBuffer | null = null
const audioDebugEnabled = ref(false)
const audioDebugEntries = ref<AudioDebugEntry[]>([])
let stopAudioDebugListener: (() => void) | null = null
let playbackDebugFrameCount = 0

const effectiveHorizontalView = computed(() => {
	if (isMobileViewport.value) {
		return isLandscapeOrientation.value
	}

	return songStore.horizontalView
})

const shouldSyncNotesScroll = computed(() => isMobileViewport.value && effectiveHorizontalView.value)
const isMobileLandscape = computed(() => isMobileViewport.value && isLandscapeOrientation.value)
const activeSidebarPanel = computed<MobileSidebarPanel>(() => {
	if (isMobileLandscape.value) {
		return mobileSidePanelTab.value
	}

	return mobileActivePanel.value === 'composition' ? 'composition' : 'library'
})
const displaySections = computed(() => songStore.resolvedSections)
const compositionRef = ref<HTMLElement | undefined>(undefined)
const sectionLibraryRef = ref<HTMLElement | undefined>(undefined)
const PRINT_BARS_PER_LINE = 4
const printShareUrl = ref<string | undefined>(undefined)
const printQrDataUrl = ref<string | undefined>(undefined)

const currentSongSnapshot = computed(() => serializeSongSnapshot())
const hasUnsavedChanges = computed(() => persistedSongSnapshot.value !== currentSongSnapshot.value)

const draftKey = computed(() => {
	if (shareDraftHash.value) {
		return buildDraftKey({ shareHash: shareDraftHash.value })
	}

	if (currentPartitureId.value) {
		return buildDraftKey({ partitureId: currentPartitureId.value })
	}

	return buildDraftKey({})
})

const drafts = useOfflineDrafts({
	snapshot: currentSongSnapshot,
	persistedSnapshot: persistedSongSnapshot,
	draftKey,
	getUserId: () => songStore.user?.id ?? null,
	getPartitureId: () => currentPartitureId.value ?? null,
	getBaseDateUpdated: () => loadedDateUpdated.value,
	onReconnectFlush: () => flushPendingSync()
})
const draftSyncStatus = drafts.status

const saveTooltip = computed(() => {
	if (!hasUnsavedChanges.value) {
		return 'Todo guardado'
	}

	if (draftSyncStatus.value === 'draft-saved' || draftSyncStatus.value === 'offline' || draftSyncStatus.value === 'pending-sync') {
		return 'Hay cambios sin guardar (con copia local segura en este dispositivo)'
	}

	return 'Hay cambios sin guardar'
})

const printableArrangement = computed(() => {
	const sectionById = new Map(songStore.sectionLibrary.map((section) => [section.id, section]))
	const blocks: { key: string, title: string, section: Section, repeats: number }[] = []

	for (const item of songStore.arrangement) {
		const section = sectionById.get(item.sectionId)
		if (!section) {
			continue
		}

		const repeats = normalizeArrangementItemRepeats(item.repeats)
		blocks.push({
			key: item.id,
			title: section.name,
			section,
			repeats
		})
	}

	if (blocks.length === 0) {
		for (const section of songStore.sectionLibrary) {
			blocks.push({
				key: section.id,
				title: section.name,
				section,
				repeats: 1
			})
		}
	}

	return blocks
})

const sectionUsageCountById = computed(() => {
	const counter: Record<string, number> = {}

	for (const arrangementItem of songStore.arrangement) {
		counter[arrangementItem.sectionId] = (counter[arrangementItem.sectionId] || 0) + 1
	}

	return counter
})

const composeSectionOptions = computed(() => {
	return songStore.sectionLibrary.map((section) => {
		const usage = sectionUsageCountById.value[section.id] || 0
		const usageLabel = usage === 1 ? '1 bloque' : `${usage} bloques`

		return {
			value: section.id,
			label: `${section.name} · ${usageLabel}`
		}
	})
})

const arrangementSectionOptions = computed(() => {
	return songStore.sectionLibrary.map((section) => ({
		value: section.id,
		label: section.name
	}))
})

const selectedSectionIndex = computed(() => {
	return songStore.sectionLibrary.findIndex((section) => section.id === selectedSectionId.value)
})

const selectedSection = computed(() => {
	if (selectedSectionIndex.value < 0) {
		return null
	}

	return songStore.sectionLibrary[selectedSectionIndex.value] || null
})

const selectedSectionInstrumentsCount = computed(() => {
	return selectedSection.value?.instruments.length || 0
})

const arrangementValues = computed({
	get: () => songStore.arrangement,
	set: (value) => {
		songStore.arrangement = value
		syncLegacySongSnapshot()
	}
})

const sectionLibraryValues = computed({
	get: () => songStore.sectionLibrary,
	set: (value) => {
		songStore.sectionLibrary = value
		syncLegacySongSnapshot()
	}
})

function syncLegacySongSnapshot() {
	songStore.syncLegacySectionsFromComposition()
}

function formatAudioDebugData(data: unknown) {
	try {
		return JSON.stringify(data, null, 2)
	} catch {
		return String(data)
	}
}

function formatDurationMs(durationMs: number) {
	if (!Number.isFinite(durationMs)) {
		return 'demasiado larga'
	}

	const totalSeconds = Math.ceil(durationMs / 1000)
	const minutes = Math.floor(totalSeconds / 60)
	const seconds = totalSeconds % 60

	if (minutes === 0) {
		return `${seconds}s`
	}

	return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds}s`
}

function getCompositionAudioLimitDescription(error: unknown) {
	if (!(error instanceof CompositionAudioRenderLimitError)) {
		return undefined
	}

	if (error.reason === 'duration') {
		return `La composición dura ${formatDurationMs(error.totalDurationMs)}. El límite de audio en el navegador es ${formatDurationMs(error.maxDurationMs)}.`
	}

	return `La composición expande ${error.renderedSections} bloques. El límite de audio en el navegador es ${error.maxRenderedSections}.`
}

function recordAudioDebugEntry(entry: AudioDebugEntry) {
	audioDebugEntries.value = [...audioDebugEntries.value.slice(-49), entry]
}

async function copyTextToClipboard(text: string) {
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(text)
		return
	}

	const textarea = document.createElement('textarea')
	textarea.value = text
	textarea.setAttribute('readonly', '')
	textarea.style.position = 'fixed'
	textarea.style.left = '-9999px'
	document.body.appendChild(textarea)
	textarea.select()
	document.execCommand('copy')
	textarea.remove()
}

async function copyAudioDebugEntries() {
	const text = audioDebugEntries.value.map((entry) => {
		const data = entry.data ? `\n${formatAudioDebugData(entry.data)}` : ''
		return `[${entry.time}] ${entry.scope}: ${entry.message}${data}`
	}).join('\n\n')

	try {
		await copyTextToClipboard(text)
		toast.add({ title: 'Audio debug copiado', color: 'primary' })
	} catch (error) {
		console.error('Error copying audio debug:', error)
		toast.add({ title: 'No se pudo copiar el debug', color: 'error' })
	}
}

function serializeSongSnapshot() {
	return JSON.stringify({
		name: songStore.name,
		bpm: songStore.bpm,
		sectionLibrary: songStore.sectionLibrary,
		arrangement: songStore.arrangement
	})
}

function markCurrentSongAsPersisted() {
	persistedSongSnapshot.value = serializeSongSnapshot()
}

async function confirmDiscardUnsavedChanges() {
	if (!hasUnsavedChanges.value) {
		return true
	}

	return await requestConfirmation(
		'Cambios sin guardar',
		'Hay cambios sin guardar en la partitura actual. Si continúas, se perderán.'
	)
}

async function persistDraftOrConfirmDiscard() {
	if (!hasUnsavedChanges.value) {
		return true
	}

	if (await drafts.saveDraftNow()) {
		return true
	}

	return await confirmDiscardUnsavedChanges()
}

function normalizeRepeats(index: number) {
	const item = songStore.arrangement[index]
	if (!item) {
		return
	}

	item.repeats = normalizeArrangementItemRepeats(item.repeats)
	syncLegacySongSnapshot()
}

function duplicateArrangementItem(index: number) {
	const source = songStore.arrangement[index]
	if (!source) {
		return
	}

	const duplicatedId = createId()
	songStore.arrangement.splice(index + 1, 0, {
		id: duplicatedId,
		sectionId: source.sectionId,
		repeats: source.repeats
	})
	selectedArrangementItemId.value = duplicatedId
	selectSection(source.sectionId)

	syncLegacySongSnapshot()
}

function removeArrangementItem(index: number) {
	const removing = songStore.arrangement[index]
	if (!removing) {
		return
	}

	if (songStore.arrangement.length <= 1) {
		toast.add({
			title: 'La composición debe tener al menos 1 bloque',
			color: 'warning'
		})
		return
	}

	songStore.arrangement.splice(index, 1)

	if (selectedArrangementItemId.value === removing.id) {
		const fallback = songStore.arrangement[index] || songStore.arrangement[index - 1]
		selectedArrangementItemId.value = fallback?.id || ''
		const fallbackSectionId = fallback?.sectionId || songStore.sectionLibrary[0]?.id || ''
		if (fallbackSectionId) {
			selectSection(fallbackSectionId)
		} else {
			selectedSectionId.value = ''
			composeSectionId.value = ''
		}
	}

	syncLegacySongSnapshot()
}

function removeLibrarySection(index: number) {
	const section = songStore.sectionLibrary[index]
	if (!section) {
		return
	}

	const usage = sectionUsageCountById.value[section.id] || 0
	if (usage > 0) {
		const blocksLabel = usage === 1 ? '1 bloque' : `${usage} bloques`
		toast.add({
			title: `No puedes borrar esta sección: aún tiene ${blocksLabel} en composición`,
			color: 'warning'
		})
		return
	}

	songStore.arrangement = songStore.arrangement.filter((item) => item.sectionId !== section.id)
	songStore.sectionLibrary.splice(index, 1)

	if (selectedSectionId.value === section.id) {
		const nextSectionId = songStore.sectionLibrary[0]?.id || ''
		if (nextSectionId) {
			selectSection(nextSectionId)
		} else {
			selectedSectionId.value = ''
			composeSectionId.value = ''
		}
	}

	const selectedExists = songStore.arrangement.some((item) => item.id === selectedArrangementItemId.value)
	if (!selectedExists) {
		selectedArrangementItemId.value = songStore.arrangement[0]?.id || ''
	}

	if (selectedSectionId.value && !songStore.sectionLibrary.some((item) => item.id === selectedSectionId.value)) {
		initializeSelectionState()
	}

	syncLegacySongSnapshot()
}

function canRemoveSection(sectionId: string) {
	return (sectionUsageCountById.value[sectionId] || 0) === 0
}

function getSectionUsageLabel(sectionId: string) {
	const usage = sectionUsageCountById.value[sectionId] || 0
	return usage === 1 ? '1 bloque' : `${usage} bloques`
}

function getRemoveBlockedMessage(sectionId: string) {
	const usage = sectionUsageCountById.value[sectionId] || 0
	if (usage === 0) {
		return ''
	}

	const blocksLabel = usage === 1 ? '1 bloque' : `${usage} bloques`
	return `No se puede borrar: aún tiene ${blocksLabel} en composición`
}

function updateLibrarySection(index: number, updatedSection: Section) {
	const current = songStore.sectionLibrary[index]
	if (!current) {
		return
	}

	songStore.sectionLibrary.splice(index, 1, {
		...updatedSection,
		id: current.id
	})
	syncLegacySongSnapshot()
}

function duplicateLibrarySection(index: number) {
	const source = songStore.sectionLibrary[index]
	if (!source) {
		return
	}

	const deepCopy: Section = JSON.parse(JSON.stringify(source))
	deepCopy.id = createId()
	deepCopy.name = `${source.name} copia`
	songStore.sectionLibrary.splice(index + 1, 0, deepCopy)
	selectSection(deepCopy.id)
	setMobilePanel('editor')
	syncLegacySongSnapshot()
}

function appendSectionToArrangement(sectionId: string, repeats = 1) {
	const itemId = createId()
	songStore.arrangement.push({
		id: itemId,
		sectionId,
		repeats: normalizeArrangementItemRepeats(repeats)
	})
	selectedArrangementItemId.value = itemId
	selectSection(sectionId)
	activeArrangementItemId.value = ''
	syncLegacySongSnapshot()
}

function appendSectionToArrangementFromLibrary(sectionId: string, repeats = 1) {
	appendSectionToArrangement(sectionId, repeats)
	if (isMobileLandscape.value) {
		mobileSidePanelTab.value = 'composition'
		mobileSidePanelOpen.value = true
		return
	}

	setMobilePanel('composition')
}

function appendSelectedSectionToArrangement() {
	const sectionId = resolveSectionId(composeSectionId.value) || selectedSectionId.value || songStore.sectionLibrary[0]?.id
	if (!sectionId) {
		return
	}

	appendSectionToArrangement(sectionId, composeRepeats.value)
	setMobilePanel('composition')
}

function selectArrangementItem(itemId: string) {
	selectedArrangementItemId.value = itemId
	const item = songStore.arrangement.find((entry) => entry.id === itemId)
	if (item) {
		selectSection(item.sectionId)
		mobileSidePanelOpen.value = false
		setMobilePanel('editor')
	}
}

function selectSectionFromLibrary(sectionId: string) {
	selectSection(sectionId)
	mobileSidePanelOpen.value = false
	setMobilePanel('editor')
}

function handleArrangementSectionChange(index: number) {
	const arrangementItem = songStore.arrangement[index]
	const sectionId = arrangementItem?.sectionId
	if (!sectionId) {
		return
	}

	selectedArrangementItemId.value = arrangementItem.id
	selectSection(sectionId)
	mobileSidePanelOpen.value = false
	setMobilePanel('editor')
	syncLegacySongSnapshot()
}

function selectSection(sectionId: string) {
	if (!sectionId) {
		return
	}

	selectedSectionId.value = sectionId
	composeSectionId.value = sectionId
}

function setArrangementSection(index: number, sectionIdValue: unknown) {
	const sectionId = resolveSectionId(sectionIdValue)
	const arrangementItem = songStore.arrangement[index]
	if (!arrangementItem || !sectionId) {
		return
	}

	arrangementItem.sectionId = sectionId
	handleArrangementSectionChange(index)
}

function resolveSectionId(value: unknown): string {
	if (typeof value === 'string') {
		return value
	}

	if (value && typeof value === 'object' && 'value' in value) {
		const nestedValue = (value as { value?: unknown }).value
		return typeof nestedValue === 'string' ? nestedValue : ''
	}

	return ''
}

function setMobilePanel(panel: MobilePanel) {
	if (!isMobileViewport.value) {
		return
	}

	if (isMobileLandscape.value) {
		if (panel === 'editor') {
			mobileSidePanelOpen.value = false
			return
		}

		mobileSidePanelOpen.value = true
		mobileSidePanelTab.value = panel === 'library' ? 'library' : 'composition'
		return
	}

	mobileActivePanel.value = panel
}

function toggleMobileSidePanel() {
	if (!isMobileLandscape.value) {
		return
	}

	mobileSidePanelOpen.value = !mobileSidePanelOpen.value
}

function focusActiveArrangementItem(itemId: string) {
	activeArrangementItemId.value = itemId
	if (typeof document === 'undefined') {
		return
	}

	const element = document.querySelector(`[data-arrangement-id="${itemId}"]`) as HTMLElement | null
	element?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

function initializeSelectionState() {
	const firstArrangement = songStore.arrangement[0]
	if (firstArrangement) {
		selectedArrangementItemId.value = firstArrangement.id
		selectSection(firstArrangement.sectionId)
		setMobilePanel('editor')
		return
	}

	const firstSection = songStore.sectionLibrary[0]
	selectedArrangementItemId.value = ''
	if (firstSection?.id) {
		selectSection(firstSection.id)
		setMobilePanel('library')
		return
	}

	selectedSectionId.value = ''
	composeSectionId.value = ''
	setMobilePanel('library')
}

function updateResponsiveMode() {
	if (typeof window === 'undefined') {
		return
	}

	const isSmallViewport = window.matchMedia('(max-width: 767px)').matches
	const isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches

	isMobileViewport.value = isSmallViewport || isTouchDevice
	isLandscapeOrientation.value = window.matchMedia('(orientation: landscape)').matches

	if (isMobileLandscape.value) {
		mobileActivePanel.value = 'editor'
	}

	if (!isMobileLandscape.value) {
		mobileSidePanelOpen.value = false
	}
}

function splitInChunks<T>(items: T[], size: number): T[][] {
	const chunkSize = Math.max(1, Math.floor(size || 1))
	const chunks: T[][] = []

	for (let index = 0; index < items.length; index += chunkSize) {
		chunks.push(items.slice(index, index + chunkSize))
	}

	return chunks
}

function getPrintableInstrumentLines(noteLines: Note[][][], repeats = 1): Note[][][] {
	const baseGroups = noteLines.flatMap((line) => line.map((group) => [...group]))
	const normalizedRepeats = normalizeArrangementItemRepeats(Number(repeats))
	const groups: Note[][] = []

	for (let repeatIndex = 0; repeatIndex < normalizedRepeats; repeatIndex++) {
		for (const group of baseGroups) {
			groups.push([...group])
		}
	}

	return splitInChunks(groups, PRINT_BARS_PER_LINE)
}

function getInstrumentSymbol(instrumentType: number, note: number): string {
	const instrument = songStore.instruments[instrumentType]
	const symbol = instrument?.possibleNotes[note]?.printSymbol

	if (!symbol) {
		return '·'
	}

	return symbol
}

function formatPrintableNote(instrumentType: number, note: Note): string {
	if (Array.isArray(note)) {
		return note.map((value) => getInstrumentSymbol(instrumentType, value)).join('/')
	}

	return getInstrumentSymbol(instrumentType, note)
}

async function printCompositionPdf() {
	if (typeof window === 'undefined') {
		return
	}

	if (currentPartitureId.value) {
		const url = window.location.href
		const svg = renderQrSvg(url, { border: 1, pixelSize: 6 })
		printQrDataUrl.value = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
		printShareUrl.value = url
	} else {
		printQrDataUrl.value = undefined
		printShareUrl.value = undefined
	}

	await nextTick()

	const previousTitle = document.title
	const printableTitle = (songStore.name || 'Partitura').trim() || 'Partitura'
	const restoreTitle = () => {
		document.title = previousTitle
	}

	document.title = printableTitle
	window.addEventListener('afterprint', restoreTitle, { once: true })
	window.print()
}

async function downloadCompositionMp3() {
	if (songStore.arrangement.length === 0 || isExporting.value) {
		return
	}

	try {
		await exportComposition(songStore.arrangement, songStore.sectionLibrary, songStore.bpm, songStore.name)
		toast.add({ title: 'MP3 descargado', color: 'primary' })
	} catch (error) {
		console.error('Error exporting MP3:', error)
		toast.add({
			title: error instanceof CompositionAudioRenderLimitError ? 'La composición es demasiado larga' : 'Error al generar el MP3',
			description: getCompositionAudioLimitDescription(error),
			color: 'error'
		})
	}
}

let addSection = (instrumentIndex?: number) => {
	let id = createId();
	let beat = songStore.beats[0]

	if (songStore.sectionLibrary.length !== 0) {
		beat = songStore.sectionLibrary[songStore.sectionLibrary.length - 1].beat;
	}

	let section: Section = {
		id,
		name: `Sección ${songStore.sectionLibrary.length + 1}`,
		instruments: [],
		beat
	};

	if (instrumentIndex !== undefined) {
		let newInstrument = songStore.instruments[instrumentIndex];
		section.instruments.push({
			id: createId(),
			type: instrumentIndex,
			alias: newInstrument.name,
			lines: 1,
			vol: 1,
			noteLines: [generateNewLine(beat.numOfGroups, beat.beatsPerBar)],
		});
	}

	songStore.sectionLibrary.push(section)
	selectSection(section.id)
	setMobilePanel('editor')
	syncLegacySongSnapshot()

}

let clearNotes = async () => {
	const confirmed = await requestConfirmation('Borrar notas', 'Vas a borrar todas las notas, ¿estás seguro?')
	if (confirmed) {

		for (const section of songStore.sectionLibrary) {
			for (const instrument of section.instruments) {

				for (const noteLineIndex in instrument.noteLines) {
					for (const noteIndex in instrument.noteLines[noteLineIndex]) {
						instrument.noteLines[noteLineIndex][noteIndex] = instrument.noteLines[noteLineIndex][noteIndex].map(() => 0);
					}
				}

			}
		}

		syncLegacySongSnapshot()

	}

}


function createPlaybackBlocks() {
	assertCanRenderCompositionAudio(songStore.arrangement, songStore.sectionLibrary, songStore.bpm)
	const sectionById = new Map(songStore.sectionLibrary.map((section) => [section.id, section]))
	const blocks: PlaybackBlock[] = []
	let currentTimeMs = 0

	for (const arrangementItem of songStore.arrangement) {
		const section = sectionById.get(arrangementItem.sectionId)
		if (!section) {
			continue
		}

		const sectionDurationMs = getSectionDurationMs(section, songStore.bpm)
		const repeats = normalizeCompositionAudioRepeats(arrangementItem.repeats)

		for (let repeatIndex = 0; repeatIndex < repeats; repeatIndex++) {
			blocks.push({
				key: `${arrangementItem.id}:${repeatIndex}`,
				arrangementItemId: arrangementItem.id,
				sectionId: arrangementItem.sectionId,
				startMs: currentTimeMs,
				endMs: currentTimeMs + sectionDurationMs
			})
			currentTimeMs += sectionDurationMs
		}
	}

	return blocks
}

function getPlaybackCacheKey() {
	return JSON.stringify({
		bpm: songStore.bpm,
		sectionLibrary: songStore.sectionLibrary,
		arrangement: songStore.arrangement
	})
}

async function getPlaybackAudioBuffer(decodeAudioContext?: AudioContext) {
	const cacheKey = getPlaybackCacheKey()
	if (playbackAudioBufferCache && playbackAudioBufferCacheKey === cacheKey) {
		emitAudioDebug('canvas', 'audio buffer cache hit', {
			duration: playbackAudioBufferCache.duration,
			length: playbackAudioBufferCache.length,
			sampleRate: playbackAudioBufferCache.sampleRate
		})
		return playbackAudioBufferCache
	}

	const startTime = performance.now()
	emitAudioDebug('canvas', 'building audio buffer', {
		arrangementItems: songStore.arrangement.length,
		sections: songStore.sectionLibrary.length,
		bpm: songStore.bpm,
		sharedDecodeContext: Boolean(decodeAudioContext)
	})
	const audioBuffer = await buildCompositionAudio(songStore.arrangement, songStore.sectionLibrary, songStore.bpm, songStore, { decodeAudioContext })
	emitAudioDebug('canvas', 'audio buffer built', {
		duration: audioBuffer.duration,
		length: audioBuffer.length,
		sampleRate: audioBuffer.sampleRate,
		elapsedMs: Math.round(performance.now() - startTime)
	})
	playbackAudioBufferCache = audioBuffer
	playbackAudioBufferCacheKey = cacheKey
	return audioBuffer
}

function ensurePlaybackAudioContext() {
	if (playbackAudioContext) {
		return playbackAudioContext
	}

	playbackAudioContext = getSharedAudioContext()
	return playbackAudioContext
}

function stopPlaybackSource(stopAudio = true) {
	if (!playbackSource) {
		return
	}

	const source = playbackSource
	playbackSource = null
	source.onended = null

	if (stopAudio) {
		try {
			source.stop()
		} catch {
		}
	}

	try {
		source.disconnect()
	} catch {
	}
}

function cancelPlaybackAnimationFrame() {
	if (!playbackAnimationFrame || typeof window === 'undefined') {
		return
	}

	cancelAnimationFrame(playbackAnimationFrame)
	playbackAnimationFrame = 0
}

function clearPlaybackHighlights() {
	for (const sectionRef of sectionsRefs.value) {
		sectionRef.clearPlaybackHighlights()
	}
}

function findPlaybackBlock(playheadMs: number) {
	let low = 0
	let high = playbackBlocks.length - 1
	let candidate: PlaybackBlock | null = null

	while (low <= high) {
		const middle = Math.floor((low + high) / 2)
		const block = playbackBlocks[middle]

		if (block.startMs <= playheadMs) {
			candidate = block
			low = middle + 1
		} else {
			high = middle - 1
		}
	}

	return candidate && candidate.endMs > playheadMs ? candidate : null
}

function syncPlaybackVisuals(playheadMs: number) {
	const activeBlock = findPlaybackBlock(playheadMs)

	if (!activeBlock) {
		if (audioDebugEnabled.value) {
			emitAudioDebug('canvas', 'no active playback block', { playheadMs, blocks: playbackBlocks.length })
		}
		activePlaybackBlockKey = ''
		activeArrangementItemId.value = ''
		clearPlaybackHighlights()
		return
	}

	if (activePlaybackBlockKey !== activeBlock.key) {
		activePlaybackBlockKey = activeBlock.key
		emitAudioDebug('canvas', 'active playback block changed', {
			key: activeBlock.key,
			sectionId: activeBlock.sectionId,
			arrangementItemId: activeBlock.arrangementItemId,
			playheadMs: Math.round(playheadMs),
			startMs: activeBlock.startMs,
			endMs: activeBlock.endMs
		})
		clearPlaybackHighlights()
		selectSection(activeBlock.sectionId)
		selectedArrangementItemId.value = activeBlock.arrangementItemId
		focusActiveArrangementItem(activeBlock.arrangementItemId)
	}

	const sectionRef = sectionsRefs.value.find((item) => item.idSection() === activeBlock.sectionId)
	if (!sectionRef) {
		emitAudioDebug('canvas', 'section ref not found for active block', { sectionId: activeBlock.sectionId })
	}
	sectionRef?.syncPlaybackTime(playheadMs - activeBlock.startMs, effectiveHorizontalView.value)
}

function finishPlayback(stopAudio = false) {
	cancelPlaybackAnimationFrame()
	stopPlaybackSource(stopAudio)
	playing.value = false
	songStore.playing = false
	activePlaybackBlockKey = ''
	activeArrangementItemId.value = ''
	clearPlaybackHighlights()
}

function runPlaybackFrame(runId: number) {
	if (!playing.value || runId !== playbackRunId || playbackDurationMs <= 0) {
		return
	}

	const elapsedMs = playbackAudioContext ? Math.max(0, (playbackAudioContext.currentTime - playbackStartedAtSec) * 1000) : 0

	if (!songStore.repeat && elapsedMs >= playbackDurationMs) {
		syncPlaybackVisuals(playbackDurationMs - 0.001)
		finishPlayback(true)
		return
	}

	const playheadMs = songStore.repeat ? elapsedMs % playbackDurationMs : Math.min(elapsedMs, playbackDurationMs)
	if (playbackDebugFrameCount < 5) {
		playbackDebugFrameCount++
		emitAudioDebug('canvas', 'playback frame', {
			frame: playbackDebugFrameCount,
			elapsedMs: Math.round(elapsedMs),
			playheadMs: Math.round(playheadMs),
			audioContextTime: playbackAudioContext?.currentTime
		})
	}
	syncPlaybackVisuals(playheadMs)
	playbackAnimationFrame = requestAnimationFrame(() => runPlaybackFrame(runId))
}

async function startPlaybackWithWebAudio(runId: number) {
	emitAudioDebug('canvas', 'web audio playback start')
	emitAudioDebug('canvas', 'audio session playback request', configurePlaybackAudioSession())
	const audioContext = ensurePlaybackAudioContext()
	if (!audioContext) {
		throw new Error('AudioContext is not available')
	}

	audioContext.onstatechange = () => emitAudioDebug('canvas', 'web audio state changed', getAudioContextDiagnostics(audioContext))
	emitAudioDebug('canvas', 'web audio unlock begin', getAudioContextDiagnostics(audioContext))
	const unlockResult = await unlockAudioContext(audioContext)
	emitAudioDebug('canvas', 'web audio unlock result', unlockResult)
	if (audioContext.state !== 'running') {
		throw new Error(`AudioContext did not start: ${audioContext.state}`)
	}
	const audioBuffer = await getPlaybackAudioBuffer(audioContext)

	if (runId !== playbackRunId || !playing.value) {
		emitAudioDebug('canvas', 'web audio start aborted after buffer', { runId, playbackRunId, playing: playing.value })
		return
	}

	const source = audioContext.createBufferSource()
	source.buffer = audioBuffer
	source.loop = songStore.repeat
	source.connect(audioContext.destination)
	source.onended = () => {
		if (!songStore.repeat && runId === playbackRunId) {
			finishPlayback(false)
		}
	}

	playbackSource = source
	playbackStartedAtSec = audioContext.currentTime + 0.02
	syncPlaybackVisuals(0)
	source.start(playbackStartedAtSec)
	emitAudioDebug('canvas', 'web audio source started', { startAt: playbackStartedAtSec, ...getAudioContextDiagnostics(audioContext) })
	playbackDebugFrameCount = 0
	playbackAnimationFrame = requestAnimationFrame(() => runPlaybackFrame(runId))
}

async function play() {
	emitAudioDebug('canvas', 'play clicked', {
		alreadyPlaying: playing.value,
		arrangementItems: songStore.arrangement.length,
		sections: songStore.sectionLibrary.length,
		userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined
	})

	if (playing.value || songStore.arrangement.length === 0) {
		emitAudioDebug('canvas', 'play ignored', { playing: playing.value, arrangementItems: songStore.arrangement.length })
		return
	}

	pause()
	let nextPlaybackBlocks: PlaybackBlock[]
	try {
		nextPlaybackBlocks = createPlaybackBlocks()
	} catch (error) {
		emitAudioDebug('canvas', 'playback render limit hit', { message: error instanceof Error ? error.message : String(error) })
		toast.add({
			title: error instanceof CompositionAudioRenderLimitError ? 'La composición es demasiado larga' : 'Error al reproducir la composición',
			description: getCompositionAudioLimitDescription(error),
			color: 'error'
		})
		return
	}

	const runId = ++playbackRunId

	playing.value = true
	songStore.playing = true
	playbackBlocks = nextPlaybackBlocks
	playbackDurationMs = playbackBlocks.at(-1)?.endMs || 0
	emitAudioDebug('canvas', 'playback timeline created', { blocks: playbackBlocks.length, durationMs: playbackDurationMs })

	if (playbackDurationMs <= 0) {
		emitAudioDebug('canvas', 'playback has no duration')
		finishPlayback(true)
		return
	}

	try {
		await startPlaybackWithWebAudio(runId)
	} catch (error) {
		console.error('Error playing composition:', error)
		emitAudioDebug('canvas', 'playback error', { message: error instanceof Error ? error.message : String(error) })

		if (runId === playbackRunId) {
			finishPlayback(true)
			toast.add({
				title: 'Error al reproducir la composición',
				description: error instanceof Error ? error.message : undefined,
				color: 'error'
			})
		}
	}
}

function pause(fullPause = true) {
	playbackRunId++
	playing.value = false
	songStore.playing = false
	cancelPlaybackAnimationFrame()
	stopPlaybackSource(fullPause)
	activePlaybackBlockKey = ''
	activeArrangementItemId.value = ''

	if (fullPause) {
		for (const sectionRef of sectionsRefs.value) {
			sectionRef.pause()
		}
	}
}

let insert = () => {

	saveSong(false);

	let text = `<iframe src="${window.location.href}" height="300" width="900"></iframe>`;

	navigator.clipboard.writeText(text)
	toast.add({ title: 'Codigo para insertar copiado', color: 'primary' })


}

let route = useRoute()
const toast = useToast()
const accessError = ref<{ statusCode: number, statusMessage: string, message: string } | null>(null)

async function goToCanvasHome() {
	accessError.value = null
	await navigateTo({ name: 'Canvas' })
}

function resetCanvasState() {
	accessError.value = null
	currentPartitureId.value = undefined
	loadedDateUpdated.value = null
	shareDraftHash.value = null
	canManageCurrentPartiture.value = false
	partitureShareVisibility.value = songStore.user ? 'private' : 'public'
	partitureSharePassword.value = ''
	showPartitureShareModal.value = false
	showPasswordModal.value = false
	passwordModalValue.value = ''
	passwordModalError.value = ''
	isLoadingPartiture.value = false
	composeRepeats.value = 1
	selectedSectionId.value = ''
	selectedArrangementItemId.value = ''
	activeArrangementItemId.value = ''
	mobileSidePanelOpen.value = false
	mobileActivePanel.value = 'library'
	mobileSidePanelTab.value = 'library'
	songStore.bpm = 90
	songStore.name = 'Partitura sin nombre'
	songStore.sections = []
	songStore.sectionLibrary = []
	songStore.arrangement = []
}

function createBlankPartiture(notify = false) {
	pause()
	resetCanvasState()
	addSection(1)
	const firstSectionId = songStore.sectionLibrary[0]?.id
	if (firstSectionId) {
		appendSectionToArrangement(firstSectionId, 1)
	}
	initializeSelectionState()
	markCurrentSongAsPersisted()

	if (notify) {
		toast.add({ title: 'Nueva partitura creada', color: 'primary' })
	}
}

async function startNewPartiture() {
	const confirmed = await persistDraftOrConfirmDiscard()
	if (!confirmed) {
		return
	}

	if (route.name !== 'Canvas') {
		shouldNotifyNewPartiture = true
		await navigateTo({ name: 'Canvas' })
		return
	}

	createBlankPartiture(true)
}

function visibilityLabel(visibility: ShareVisibility) {
	switch (visibility) {
		case 'private':
			return 'Privada'
		case 'password':
			return 'Con contraseña'
		default:
			return 'Pública'
	}
}

async function shareLink() {
	const url = window.location.href

	if (navigator.share) {
		try {
			await navigator.share({
				title: songStore.name || 'Partitura',
				url
			})
		} catch {
			// User cancelled or error — ignore
		}
		return
	}

	await copyTextToClipboard(url)
	toast.add({ title: 'Enlace copiado al portapapeles', color: 'primary' })
}

function openPartitureShareModal() {
	partitureSharePassword.value = ''
	showPartitureShareModal.value = true
}

function closePartitureShareModal() {
	showPartitureShareModal.value = false
	partitureSharePassword.value = ''
}

async function savePartitureShare() {
	if (!currentPartitureId.value || isSavingPartitureShare.value) {
		return
	}

	if (partitureShareVisibility.value === 'password' && !partitureSharePassword.value.trim()) {
		toast.add({
			title: 'Falta la contraseña',
			description: 'Para esta visibilidad necesitas definir una contraseña.',
			color: 'warning'
		})
		return
	}

	isSavingPartitureShare.value = true

	try {
		await $fetch(`/api/partitures/${currentPartitureId.value}/share`, {
			method: 'POST',
			body: {
				visibility: partitureShareVisibility.value,
				password: partitureSharePassword.value
			}
		})

		toast.add({
			title: 'Visibilidad actualizada',
			description: `La partitura ahora está en modo ${visibilityLabel(partitureShareVisibility.value)}.`,
			color: 'primary'
		})
		closePartitureShareModal()
	} catch {
		toast.add({
			title: 'No se pudo actualizar la visibilidad',
			color: 'error'
		})
	} finally {
		isSavingPartitureShare.value = false
	}
}

function requestPartiturePassword(errorMessage = ''): Promise<string | null> {
	passwordModalValue.value = ''
	passwordModalError.value = errorMessage
	showPasswordModal.value = true

	return new Promise((resolve) => {
		passwordModalResolver = resolve
	})
}

function cancelPasswordModal() {
	showPasswordModal.value = false
	if (passwordModalResolver) {
		passwordModalResolver(null)
		passwordModalResolver = null
	}
}

function submitPasswordModal() {
	const normalizedPassword = passwordModalValue.value.trim()
	if (!normalizedPassword) {
		passwordModalError.value = 'La contraseña es obligatoria.'
		return
	}

	showPasswordModal.value = false
	passwordModalError.value = ''

	if (passwordModalResolver) {
		passwordModalResolver(normalizedPassword)
		passwordModalResolver = null
	}
}

interface CanvasRouteState {
	query: Record<string, unknown>
	params: Record<string, unknown>
	hash?: string
	name?: unknown
}

function getHashShareParameter(canvasRoute: CanvasRouteState) {
	const hash = typeof canvasRoute.hash === 'string'
		? canvasRoute.hash
		: typeof window !== 'undefined'
			? window.location.hash
			: ''

	if (!hash.includes('share')) {
		return null
	}

	try {
		const normalizedHashPath = hash.replace('#/', '')
		const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
		return new URL(normalizedHashPath, origin).searchParams.get('share')
	} catch {
		return null
	}
}

async function initializeCanvasRoute(canvasRoute: CanvasRouteState) {
	drafts.pauseAutosave()
	try {
		await initializeCanvasRouteInternal(canvasRoute)
	} finally {
		drafts.resumeAutosave()
	}
}

async function initializeCanvasRouteInternal(canvasRoute: CanvasRouteState) {
	if (songStore.sectionLibrary.length === 0 && songStore.sections.length > 0) {
		songStore.initializeCompositionFromLegacy()
		syncLegacySongSnapshot()
	}

	let possibleShare = canvasRoute.query.share
	if (canvasRoute.query.share === undefined) {
		possibleShare = getHashShareParameter(canvasRoute)
	}

	if (typeof canvasRoute.params.id === "string" && canvasRoute.params.id) {
		try {
			atob(canvasRoute.params.id)
			possibleShare = canvasRoute.params.id
		} catch {
		}
	}

	if (typeof possibleShare === 'string') {
		accessError.value = null
		canManageCurrentPartiture.value = false
		shareDraftHash.value = hashShareParam(possibleShare)
		loadedDateUpdated.value = null
		let oldFormat = JSON.parse(atob(possibleShare))

		let version = typeof oldFormat.version === 'number' ? oldFormat.version : (oldFormat.beat ? 1 : 2)
		let newFormat = migratePartiture({ version, ...oldFormat })
		const normalizedComposition = normalizeCompositionData(newFormat.sectionLibrary, newFormat.arrangement)

		if (normalizedComposition) {
			songStore.applyComposition(normalizedComposition.sectionLibrary, normalizedComposition.arrangement)
		} else {
			const fallbackComposition = buildCompositionFromLegacySong(newFormat.song)
			songStore.applyComposition(fallbackComposition.sectionLibrary, fallbackComposition.arrangement)
		}
		currentPartitureId.value = undefined
		songStore.bpm = newFormat.bpm
		songStore.name = newFormat.name
	} else if (typeof canvasRoute.query.id === 'string' || typeof canvasRoute.params.id === "string" && canvasRoute.params.id) {
		accessError.value = null
		shareDraftHash.value = null
		isLoadingPartiture.value = true
		let partiture = ""

		if (typeof canvasRoute.query.id === 'string') {
			partiture = canvasRoute.query.id
		} else if (typeof canvasRoute.params.id === "string") {
			partiture = canvasRoute.params.id
		}

		try {
			const metadata = await loadPartitureWithPasswordFlow(partiture)
			currentPartitureId.value = partiture
			loadedDateUpdated.value = metadata.dateUpdated
			canManageCurrentPartiture.value = metadata.canManage
			if (metadata.visibility === 'private' || metadata.visibility === 'password') {
				partitureShareVisibility.value = metadata.visibility
			} else {
				partitureShareVisibility.value = 'public'
			}
		} catch (error: any) {
			canManageCurrentPartiture.value = false
			const statusCode = error?.statusCode
			if (statusCode === 401) {
				accessError.value = {
					statusCode: 401,
					statusMessage: 'Acceso cancelado',
					message: 'No se pudo validar la contraseña para abrir esta partitura.'
				}
			} else
				if (statusCode === 403) {
					accessError.value = {
						statusCode: 403,
						statusMessage: 'Acceso denegado',
						message: 'No tienes acceso a esta partitura.'
					}
				} else if (statusCode === 404) {
					accessError.value = {
						statusCode: 404,
						statusMessage: 'Partitura no encontrada',
						message: 'La partitura no existe o ya no está disponible.'
					}
				} else {
					accessError.value = {
						statusCode: 500,
						statusMessage: 'Error al abrir la partitura',
						message: 'No se pudo abrir la partitura. Inténtalo de nuevo.'
					}
				}

			return
		} finally {
			isLoadingPartiture.value = false
		}
	} else {
		createBlankPartiture(shouldNotifyNewPartiture)
		shouldNotifyNewPartiture = false
		await maybeOfferDraftRecovery()
		return
	}

	initializeSelectionState()
	markCurrentSongAsPersisted()
	await maybeOfferDraftRecovery()
}

async function maybeOfferDraftRecovery() {
	const draft = await drafts.readDraft(draftKey.value)
	if (!draft) {
		return
	}

	if (draft.snapshot === persistedSongSnapshot.value) {
		await drafts.discardDraft(draftKey.value)
		return
	}

	const serverChangedSinceDraft = Boolean(
		draft.baseDateUpdated && loadedDateUpdated.value && draft.baseDateUpdated !== loadedDateUpdated.value
	)
	const recover = await requestConfirmation(
		'Cambios sin guardar',
		serverChangedSinceDraft
			? 'Tienes cambios sin guardar de una sesión anterior en este dispositivo, pero la partitura también cambió en el servidor. Si los recuperas y guardas, sobrescribirás la versión del servidor. ¿Quieres recuperarlos?'
			: 'Tienes cambios sin guardar de una sesión anterior en este dispositivo. ¿Quieres recuperarlos?'
	)

	if (!recover) {
		await drafts.discardDraft(draftKey.value)
		return
	}

	const parsed = parseDraftSnapshot(draft.snapshot)
	if (!parsed) {
		await drafts.discardDraft(draftKey.value)
		return
	}

	songStore.applyComposition(parsed.sectionLibrary, parsed.arrangement)
	songStore.name = parsed.name
	songStore.bpm = parsed.bpm
	initializeSelectionState()

	if (draft.pendingSync && songStore.user && drafts.isOnline.value) {
		await flushPendingSync()
	}
}

async function loadPartitureWithPasswordFlow(partitureId: string) {
	let password = ''
	let shouldShowRetryMessage = false

	while (true) {
		try {
			return await loadPartiture(partitureId, password)
		} catch (error: any) {
			if (error?.statusCode !== 401) {
				throw error
			}

			isLoadingPartiture.value = false
			const enteredPassword = await requestPartiturePassword(
				shouldShowRetryMessage ? 'Contraseña incorrecta. Inténtalo de nuevo.' : ''
			)

			if (!enteredPassword) {
				throw createError({ statusCode: 401, statusMessage: 'Password required' })
			}

			password = enteredPassword
			shouldShowRetryMessage = true
			isLoadingPartiture.value = true
		}
	}
}

function handleBeforeUnload(event: BeforeUnloadEvent) {
	if (!hasUnsavedChanges.value) {
		return
	}

	void drafts.saveDraftNow()

	if (drafts.isAvailable.value && !drafts.isDraftWritePending.value) {
		return
	}

	event.preventDefault()
	event.returnValue = ''
}

watch(() => songStore.repeat, (repeat) => {
	if (playbackSource) {
		playbackSource.loop = repeat
	}
})

let isSyncingSong = false

async function keepChangesAsOfflineDraft() {
	if (songStore.user) {
		await drafts.markPendingSync()
		toast.add({
			title: 'Sin conexión',
			description: 'Cambios guardados en este dispositivo. Se enviarán automáticamente al recuperar la conexión.',
			color: 'warning'
		})
	} else {
		await drafts.saveDraftNow()
		toast.add({
			title: 'Sin conexión',
			description: 'Borrador guardado en este dispositivo. Vuelve a pulsar Guardar cuando tengas conexión.',
			color: 'warning'
		})
	}
}

async function persistAsNewPartiture(): Promise<boolean> {
	const createdPartiture = await createPartiture()

	if (!createdPartiture) {
		return false
	}

	markCurrentSongAsPersisted()
	await drafts.clearCurrentDraft()
	shareDraftHash.value = null
	currentPartitureId.value = createdPartiture
	canManageCurrentPartiture.value = Boolean(songStore.user)
	partitureShareVisibility.value = songStore.user ? 'private' : 'public'
	loadedDateUpdated.value = await fetchPartitureDateUpdated(createdPartiture).catch(() => null)

	await navigateTo({
		name: 'Partiture',
		params: {
			id: createdPartiture
		}
	})

	return true
}

let saveSong = async (notify = true, forceAskClone = false) => {
	if (isSyncingSong) {
		return
	}

	const hasCurrentPartiture = typeof currentPartitureId.value === 'string'
	let shouldCreateCopy = !hasCurrentPartiture

	if (!shouldCreateCopy && (songStore.user === undefined || forceAskClone)) {
		const confirmed = await requestConfirmation('Crear copia', 'Vas a crear una nueva copia de la canción, ¿estás seguro?')
		if (!confirmed) {
			return
		}
		shouldCreateCopy = true
	}

	if (!shouldCreateCopy && typeof currentPartitureId.value === 'string') {
		const partitureId = currentPartitureId.value
		let retryAsClone = false

		isSyncingSong = true
		try {
			await updatePartiture(partitureId)
			markCurrentSongAsPersisted()
			await drafts.clearCurrentDraft()
			loadedDateUpdated.value = await fetchPartitureDateUpdated(partitureId).catch(() => loadedDateUpdated.value)
		} catch (error) {
			if (isNetworkError(error)) {
				await keepChangesAsOfflineDraft()
				return
			}

			if (isForbiddenError(error)) {
				retryAsClone = true
			} else {
				console.error(error)
				toast.add({ title: 'No se pudo guardar', description: 'Inténtalo de nuevo.', color: 'error' })
				return
			}
		} finally {
			isSyncingSong = false
		}

		if (retryAsClone) {
			return await saveSong(notify, true)
		}
	} else {
		isSyncingSong = true
		try {
			const created = await persistAsNewPartiture()
			if (!created) {
				toast.add({ title: 'No se pudo guardar', description: 'El servidor no devolvió la partitura creada.', color: 'error' })
				return
			}
		} catch (error) {
			if (isNetworkError(error)) {
				await keepChangesAsOfflineDraft()
				return
			}

			console.error(error)
			toast.add({ title: 'No se pudo guardar', description: 'Inténtalo de nuevo.', color: 'error' })
			return
		} finally {
			isSyncingSong = false
		}
	}

	navigator.clipboard.writeText(window.location.href)

	if (notify) {
		toast.add({ title: 'Enlace copiado al portapapeles', color: 'primary' })
	}
}

async function flushPendingSync() {
	if (isSyncingSong || !songStore.user || !drafts.hasPendingSync.value) {
		return
	}

	isSyncingSong = true
	try {
		const partitureId = currentPartitureId.value

		if (typeof partitureId === 'string') {
			// Best-effort: si la lectura directa no está permitida, se sincroniza sin chequeo de conflicto
			const serverDateUpdated = await fetchPartitureDateUpdated(partitureId).catch((error) => {
				if (isNetworkError(error)) {
					throw error
				}

				return null
			})

			if (loadedDateUpdated.value && serverDateUpdated && serverDateUpdated !== loadedDateUpdated.value) {
				const overwrite = await requestConfirmation(
					'Conflicto de versiones',
					'La partitura cambió en el servidor mientras estabas sin conexión. Si continúas, la sobrescribirás con tu versión local. ¿Quieres continuar?'
				)
				if (!overwrite) {
					return
				}
			}

			await updatePartiture(partitureId)
			markCurrentSongAsPersisted()
			await drafts.clearCurrentDraft()
			loadedDateUpdated.value = await fetchPartitureDateUpdated(partitureId).catch(() => serverDateUpdated)
		} else {
			const created = await persistAsNewPartiture()
			if (!created) {
				// El servidor pudo aceptar el alta sin devolver el id: no reintentar en bucle creando duplicados
				await drafts.clearPendingSync()
				toast.add({ title: 'No se pudo sincronizar', description: 'Guarda manualmente para resolverlo.', color: 'error' })
				return
			}
		}

		toast.add({ title: 'Cambios sincronizados', color: 'primary' })
	} catch (error) {
		if (isNetworkError(error)) {
			return
		}

		if (isAuthError(error)) {
			toast.add({
				title: 'Sesión caducada',
				description: 'Inicia sesión para sincronizar tus cambios; siguen guardados en este dispositivo.',
				color: 'warning'
			})
			return
		}

		console.error(error)
		toast.add({ title: 'No se pudo sincronizar', description: 'Guarda manualmente para resolverlo.', color: 'error' })
	} finally {
		isSyncingSong = false
	}
}

function requestConfirmation(title: string, message: string): Promise<boolean> {
	confirmDialogTitle.value = title
	confirmDialogMessage.value = message
	showConfirmModal.value = true

	return new Promise((resolve) => {
		confirmResolver = resolve
	})
}

function resolveConfirm(value: boolean) {
	showConfirmModal.value = false
	if (confirmResolver) {
		confirmResolver(value)
		confirmResolver = null
	}
}

onBeforeRouteUpdate(async (to) => {
	const canLeave = await persistDraftOrConfirmDiscard()
	if (!canLeave) {
		return false
	}

	pause()
	await initializeCanvasRoute(to)
})

onBeforeRouteLeave(async () => {
	const canLeave = await persistDraftOrConfirmDiscard()
	if (!canLeave) {
		return false
	}

	pause()
})

onMounted(async () => {
	audioDebugEnabled.value = isAudioDebugEnabled()
	if (audioDebugEnabled.value) {
		stopAudioDebugListener = onAudioDebug(recordAudioDebugEntry)
		emitAudioDebug('canvas', 'audio debug enabled', {
			userAgent: navigator.userAgent,
			platform: navigator.platform,
			maxTouchPoints: navigator.maxTouchPoints
		})
	}

	updateResponsiveMode()
	window.addEventListener('resize', updateResponsiveMode)
	window.addEventListener('orientationchange', updateResponsiveMode)
	window.addEventListener('beforeunload', handleBeforeUnload)

	drafts.start()

	await initializeCanvasRoute(route)

	dragAndDrop({
		parent: compositionRef,
		values: arrangementValues,
		dragHandle: '.arrangement-handle',
	})

	dragAndDrop({
		parent: sectionLibraryRef,
		values: sectionLibraryValues,
		dragHandle: '.section-library-handle',
	})


})

onBeforeUnmount(() => {
	pause()
	drafts.stop()
	stopAudioDebugListener?.()
	stopAudioDebugListener = null

	if (typeof window === 'undefined') {
		return
	}

	window.removeEventListener('resize', updateResponsiveMode)
	window.removeEventListener('orientationchange', updateResponsiveMode)
	window.removeEventListener('beforeunload', handleBeforeUnload)
})



</script>

<style>
.print-only {
	display: none;
}

.print-sheet {
	padding: 0;
	color: #111;
	font-family: 'Times New Roman', Times, serif;
	max-width: 100%;
}

.print-header {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 14px;
	padding: 0 0 10px;
	border-bottom: 3px double #111;
}

.print-header-text {
	flex: 1;
	min-width: 0;
}

.print-header-text h1 {
	margin: 0;
	font-size: 24px;
	font-weight: 700;
}

.print-header-text p {
	margin: 6px 0 0;
	font-size: 13px;
}

.print-share {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	flex-shrink: 0;
	gap: 4px;
}

.print-qr {
	width: 64px;
	height: 64px;
}

.print-share-url {
	margin: 0;
	max-width: 90px;
	font-size: 8px;
	text-align: right;
	word-break: break-all;
	color: #333;
}

.print-block {
	margin-top: 16px;
	padding-top: 6px;
	border-top: 1px solid #d8d8d8;
}

.print-block h2 {
	margin: 0 0 10px;
	font-size: 16px;
	font-weight: 700;
	break-after: avoid;
}

.print-instrument {
	margin-bottom: 12px;
}

.print-instrument h3 {
	margin: 0 0 5px;
	font-size: 14px;
	font-weight: 700;
	break-after: avoid;
}

.print-line {
	display: grid;
	gap: 8px;
	margin-bottom: 8px;
	break-inside: avoid;
}

.print-group {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(16px, 1fr));
	gap: 0;
	padding: 0;
	border: 1px solid #111;
	min-height: 30px;
	background: #fff;
}

.print-note {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	font-weight: 700;
	line-height: 1;
	padding: 4px 2px;
	border-right: 1px solid #d2d2d2;
}

.print-note:last-child {
	border-right: 0;
}

@media print {
	@page {
		size: A4 portrait;
		margin: 0;
	}

	body {
		background: #fff;
	}

	main {
		padding: 0 !important;
	}

	.screen-only {
		display: none !important;
	}

	.print-only {
		display: block !important;
	}

	.print-sheet {
		padding: 10mm;
		box-sizing: border-box;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}
}
</style>

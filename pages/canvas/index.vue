<template>
	<div
		class="overflow-x-clip bg-slate-50 min-h-screen"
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
					data-playback-toolbar
					class="sticky top-0 z-[45] min-h-[49px] border-b border-default bg-white shadow-sm md:min-h-[59px]"
				>
					<!-- Desktop toolbar -->
					<div
						class="w-full items-center justify-center-safe overflow-x-auto gap-2 px-5 py-2"
						:class="isMobileViewport ? 'hidden' : 'hidden md:flex'"
					>
						<!-- Playback controls -->
						<div class="contents">
							<UTooltip :text="songStore.playing ? 'Parar reproducción' : 'Reproducir canción'">
								<UButton
									color="primary"
									size="sm"
									class="h-9"
									:class="{ 'sticky left-0 z-10 shrink-0': songStore.playing }"
									:disabled="!songStore.playing && displaySections.length === 0"
									:label="songStore.playing ? 'Parar' : undefined"
									:icon="songStore.playing ? 'i-lucide-square' : 'i-lucide-play'"
									@click="songStore.playing ? pause() : play()"
									:aria-label="songStore.playing ? 'Parar reproducción' : 'Reproducir canción'"
								/>
							</UTooltip>
							<UTooltip :text="songStore.repeat ? 'Desactivar repetición' : 'Activar repetición'">
								<UButton
									:color="songStore.repeat ? 'primary' : 'neutral'"
									size="sm"
									class="h-9"
									variant="outline"
									icon="i-lucide-repeat"
									@click="() => { songStore.repeat = !songStore.repeat }"
									:aria-label="songStore.repeat ? 'Desactivar repetición' : 'Activar repetición'"
								/>
							</UTooltip>
							<ScoreViewMenu v-if="!isMobileViewport" :color-note="colorNote" v-model:show-hands="showHands" />
							<div v-if="!isMobileViewport && selectedSection?.instruments.length" class="score-modes" role="group" aria-label="Modo de partitura">
								<button :aria-pressed="reading" @click="reading = true"><UIcon name="i-lucide-book-open" />Leer</button>
								<button :aria-pressed="!reading" @click="reading = false"><UIcon name="i-lucide-pencil" />Editar</button>
							</div>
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
								data-tour="save"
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

						<UButton class="hidden xl:inline-flex" icon="i-lucide-printer" variant="ghost"
							aria-label="Generar PDF" @click="printCompositionPdf()">PDF</UButton>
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

					<!-- Mobile toolbar -->
					<div
						v-if="isMobileViewport"
						class="mobile-tools flex w-full items-center flex-nowrap gap-1 overflow-x-auto bg-white px-2 py-1.5"
					>
						<UTooltip v-if="isMobileLandscape" :text="mobileSidePanelOpen ? 'Cerrar panel lateral' : 'Abrir panel lateral'">
							<UButton
								:color="mobileSidePanelOpen ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								:variant="mobileSidePanelOpen ? 'solid' : 'outline'"
								icon="i-lucide-panel-left"
								v-help="{ title: 'Cortes y composición', text: 'Abre el panel lateral para cambiar de corte u ordenar la composición.' }"
								@click="toggleMobileSidePanel"
								data-tour="side-panel"
								:aria-label="mobileSidePanelOpen ? 'Cerrar panel lateral' : 'Abrir panel lateral'"
							/>
						</UTooltip>
						<UTooltip :text="songStore.playing ? 'Parar reproducción' : 'Reproducir canción'">
							<UButton
								color="primary"
								size="sm"
								class="h-8 shrink-0"
								:class="{ 'sticky left-0 z-10': songStore.playing }"
								:disabled="!songStore.playing && displaySections.length === 0"
								:label="songStore.playing ? 'Parar' : undefined"
								:icon="songStore.playing ? 'i-lucide-square' : 'i-lucide-play'"
								v-help="{ title: songStore.playing ? 'Parar' : 'Reproducir', text: 'Reproduce la canción entera siguiendo la composición. En el editor, el botón del corte reproduce solo ese corte.' }"
								@click="songStore.playing ? pause() : play()"
								:aria-label="songStore.playing ? 'Parar reproducción' : 'Reproducir canción'"
							/>
						</UTooltip>
						<UTooltip :text="songStore.repeat ? 'Desactivar repetición' : 'Activar repetición'">
							<UButton
								v-help="{ title: 'Repetir', text: 'Cuando está activo, la reproducción vuelve a empezar al llegar al final.' }"
								:color="songStore.repeat ? 'primary' : 'neutral'"
								size="sm"
								class="h-8 shrink-0"
								variant="outline"
								icon="i-lucide-repeat"
								@click="() => { songStore.repeat = !songStore.repeat }"
								:aria-label="songStore.repeat ? 'Desactivar repetición' : 'Activar repetición'"
							/>
						</UTooltip>
						<button class="min-w-0 flex-1 text-left leading-tight" aria-label="Nombre y tempo de la partitura" @click="showActionsSheet = true">
							<strong class="block truncate text-sm">{{ songStore.name || 'Sin título' }}</strong>
							<span class="text-xs text-slate-600">{{ songStore.bpm }} BPM</span>
						</button>
						<CanvasSyncStatus :status="draftSyncStatus" />
						<ScoreViewMenu mobile :color-note="colorNote" v-model:show-hands="showHands" v-model:show-nav="showNav"
							:portrait-editor="!isMobileLandscape && mobileActivePanel === 'editor'" />
						<UTooltip :text="saveTooltip">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								:color="hasUnsavedChanges ? 'warning' : 'neutral'"
								:variant="hasUnsavedChanges ? 'solid' : 'ghost'"
								icon="i-lucide-save"
								v-help="{ title: 'Guardar', text: 'Guarda la partitura en tu cuenta. Se resalta cuando hay cambios sin guardar.' }"
								@click="saveSong(true)"
								data-tour="save"
								aria-label="Guardar canción"
							/>
						</UTooltip>
						<UTooltip text="Más acciones">
							<UButton
								size="sm"
								class="h-8 shrink-0"
								icon="i-lucide-ellipsis-vertical"
								variant="ghost"
								v-help="{ title: 'Más acciones', text: 'Nombre, tempo, PDF, MP3 y el resto de opciones de la partitura.' }"
								@click="() => { showActionsSheet = true }"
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
					class="w-full"
				>
					<div
						class="mt-2 grid w-full gap-3 p-3 pb-20 md:gap-2"
						:class="isMobileViewport ? 'mobile-score' : 'md:grid-cols-[274px_minmax(0,1fr)] md:p-3'">
						<aside
							:inert="isMobileLandscape && !mobileSidePanelOpen"
							v-show="!isMobileViewport || isMobileLandscape || mobileActivePanel !== 'editor'"
							class="min-w-0 rounded-lg border border-default bg-white p-3"
							:class="isMobileLandscape
								? [
									'fixed inset-y-0 left-0 z-50 w-[20rem] overflow-y-auto rounded-none border-y-0 border-l-0 shadow-xl transition-transform duration-200',
									mobileSidePanelOpen ? 'translate-x-0' : '-translate-x-full'
								]
								: ''"
						>
							<div
								v-if="isMobileLandscape"
								class="sticky top-0 z-10 -mx-3 mb-4 border-b border-default bg-white px-4 py-2"
							>
								<div class="flex items-center gap-2">
									<UButton
										:variant="mobileSidePanelTab === 'library' ? 'solid' : 'outline'"
										:color="mobileSidePanelTab === 'library' ? 'primary' : 'neutral'"
										size="sm"
										class="flex-1"
										@click="() => { mobileSidePanelTab = 'library' }"
									>
										<span class="inline-flex items-center gap-1">
											<UIcon
												name="i-lucide-library"
												class="h-4 w-4"
											/>
											<span>Cortes</span>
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
										@click="() => { mobileSidePanelTab = 'composition' }"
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
									<h3 class="text-base font-semibold">Cortes</h3>
									<div class="flex items-center gap-2">
										<UBadge
											color="neutral"
											variant="subtle"
										>{{ songStore.sectionLibrary.length }}</UBadge>
										<UTooltip text="Añadir corte">
											<UButton
												size="xs"
												variant="outline"
												icon="i-lucide-folder-plus"
												aria-label="Añadir corte"
												@click="addSection()"
											>Nuevo</UButton>
										</UTooltip>
									</div>
								</div>

								<div
									ref="sectionLibraryRef"
									class="grid grid-cols-1 gap-2"
								>
									<div
										v-for="(section, index) in songStore.sectionLibrary"
										:key="section.id"
										class="flex min-w-0 items-center gap-2 rounded-md border p-2 transition-colors cursor-pointer"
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
										<button class="flex min-h-10 min-w-0 flex-1 items-center gap-2 overflow-hidden text-left">
											<p class="min-w-0 flex-1 break-words text-sm font-medium leading-snug [overflow-wrap:anywhere]">{{ section.name }}</p>
											<UBadge
												color="neutral"
												variant="soft"
												size="xs"
												class="shrink-0"
											>{{ getSectionUsageLabel(section.id) }}</UBadge>
										</button>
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
								<h3 class="mb-2 text-base font-semibold">Composición</h3>
								<p class="mb-3 text-xs text-zinc-600">Elige el corte y las repeticiones de cada bloque.</p>
								<div class="mb-3 grid gap-2">
									<USelectMenu
										v-model="composeSectionId"
										:items="composeSectionOptions"
										value-key="value"
										label-key="label"
										class="min-w-0"
										:ui="{
											base: 'h-auto min-h-8 min-w-0 items-center !justify-start text-left',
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
											class="w-24 shrink-0"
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
									class="grid grid-cols-1 gap-2"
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
											:aria-label="'Corte del bloque ' + (index + 1)"
											value-key="value"
											label-key="label"
											class="min-w-0 flex-1 basis-40"
											:ui="{
												base: 'h-auto min-h-8 min-w-0 items-center !justify-start text-left',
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
										<div class="block-controls" @click.stop>
											<UInput
												v-model.number="item.repeats"
												type="number"
												min="1"
												:max="MAX_ARRANGEMENT_ITEM_REPEATS"
												class="min-w-0 flex-1"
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
											<UButton icon="i-lucide-arrow-up" color="neutral" variant="ghost" aria-label="Subir bloque"
												:disabled="!index" @click="moveBlock(index, -1)" />
											<UButton icon="i-lucide-arrow-down" color="neutral" variant="ghost" aria-label="Bajar bloque"
												:disabled="index === songStore.arrangement.length - 1" @click="moveBlock(index, 1)" />
										</div>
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
							class="min-w-0"
						>
							<p
								v-if="!selectedSection"
								class="rounded-lg border border-dashed border-default bg-white p-4 text-sm text-gray-500"
							>
								Selecciona una sección de la biblioteca para empezar a editar.
							</p>
							<SongSection
								v-else
								:key="selectedSection.id"
								ref="sectionView"
								v-model:reading="reading"
								v-model:mixer-open="mixerOpen"
								:show-hands="showHands"
								v-model:solo-audio="solos[selectedSection.id]"
								v-model:excluded-audio="excluded[selectedSection.id]"
								:section="selectedSection"
								:horizontal-view="effectiveHorizontalView"
								:mobile="isMobileViewport"
								@update:section="updateLibrarySection(selectedSectionIndex, $event)"
							/>
						</div>
					</div>
				</div>

				<!-- Mobile portrait bottom navigation -->
				<nav
					v-if="isMobileViewport && !isMobileLandscape && (showNav || mobileActivePanel !== 'editor')"
					data-playback-nav
					class="fixed bottom-0 inset-x-0 z-40 border-t border-default bg-white"
					style="padding-bottom: env(safe-area-inset-bottom, 0px)"
				>
					<div class="grid grid-cols-3 h-14">
						<button
							class="relative flex flex-col items-center justify-center gap-0.5 transition-colors"
							:class="mobileActivePanel === 'library' ? 'text-primary' : 'text-gray-500'"
							:aria-current="mobileActivePanel === 'library' ? 'page' : undefined"
							@click="setMobilePanel('library')"
						>
							<UIcon
								name="i-lucide-library"
								class="h-5 w-5"
							/>
							<span class="text-xs font-semibold">Cortes</span>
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
							:aria-current="mobileActivePanel === 'composition' ? 'page' : undefined"
							@click="setMobilePanel('composition')"
						>
							<UIcon
								name="i-lucide-list-music"
								class="h-5 w-5"
							/>
							<span class="text-xs font-semibold">Composición</span>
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
							:aria-current="mobileActivePanel === 'editor' ? 'page' : undefined"
							@click="setMobilePanel('editor')"
						>
							<UIcon
								name="i-lucide-music"
								class="h-5 w-5"
							/>
							<span class="text-xs font-semibold">{{ reading ? 'Lectura' : 'Editor' }}</span>
						</button>
					</div>
				</nav>

				<!-- Mobile actions sheet -->
				<USlideover
					v-model:open="showActionsSheet"
					title="Partitura"
					description="Nombre, tempo y opciones de la canción"
					:ui="{ content: 'max-h-[90dvh]' }"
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
								<UButton v-if="currentPartitureId" variant="ghost" icon="i-lucide-link" @click="showActionsSheet = false; shareLink()">Compartir enlace</UButton>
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
								<UButton variant="ghost" icon="i-lucide-book-open" :to="{ name: 'Guide' }">Guía de uso</UButton>
							</div>
						</div>
					</template>
				</USlideover>

				<HoldHelpDialog />

				<UModal
					v-model:open="showSettingsModal"
					title="Ajustes"
					description="El ajuste de mordente se guarda en este navegador."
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
						<fieldset class="mt-5 grid gap-3 text-sm">
							<legend class="mb-2 font-semibold">Mordente (flam)</legend>
							<label class="flex items-center gap-3">
								Intensidad
								<input v-model.number="songStore.flamVolume" class="min-w-0 flex-1" type="range" min="5" max="100" step="5">
								{{ songStore.flamVolume }} %
							</label>
							<label class="flex items-center gap-3">
								Separación
								<input v-model.number="songStore.flamDelay" class="min-w-0 flex-1" type="range" min="5" max="60">
								{{ songStore.flamDelay }} ms
							</label>
							<p>Se aplica al volver a reproducir y al exportar. En golpes rápidos se acorta la separación.</p>
							<button class="justify-self-start text-orange-700" @click="songStore.flamVolume = 40; songStore.flamDelay = 25">Restablecer mordente</button>
						</fieldset>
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

			<EditorTour v-if="practising" :start="tourStart" :has-score="tourOrigin.startsWith('/canvas/')" :progress="tourProgress" :prepare="prepareTour" @leave="leaveTour" />

			<ScorePrintSheet v-if="printing" :print-share-url="printShareUrl" :print-qr-data-url="printQrDataUrl" />
		</template>

	</div>
</template>

<script lang="ts" setup>
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { renderSVG as renderQrSvg } from 'uqr';
import type { SongSection } from '#build/components';
import { dragAndDrop } from '@formkit/drag-and-drop/vue';
import type { Section } from '@/stores/songStore';
import { buildCompositionFromLegacySong, MAX_ARRANGEMENT_ITEM_REPEATS, normalizeArrangementItemRepeats, normalizeCompositionData } from '@/utils/composition';
import { createId } from '@/utils/id';
import { useAudioExporter } from '@/composables/useAudioExporter';
import {
	assertCanRenderCompositionAudio,
	prepareScore,
	preloadScoreSamples,
	CompositionAudioRenderLimitError,
	normalizeCompositionAudioRepeats
} from '@/utils/compositionAudio';
import { getSectionWindow } from '@/utils/sectionCut';
import {
	configurePlaybackAudioSession,
	getAudioContextDiagnostics,
	startAudioContext,
	watchAudioReturn
} from '@/utils/browserAudio';
import { mixerLevels, startScorePlayback } from '@/utils/scorePlayback'
import { createPracticeScore } from '@/utils/practiceScore';
import type { TourStage } from '@/utils/tour';
import { isMobileScreen } from '@/utils/viewport';
import { emitAudioDebug, type AudioDebugEntry, isAudioDebugEnabled, onAudioDebug } from '@/utils/audioDebug';

type MobilePanel = 'library' | 'composition' | 'editor'
type MobileSidebarPanel = 'library' | 'composition'
type PlaybackBlock = {
	key: string
	arrangementItemId: string
	sectionId: string
	startMs: number
	endMs: number
	// Where the block starts inside its section, after any cut pulses.
	fromMs: number
}

definePageMeta({
	name: "Canvas"
})

let playing = ref(false);
const sectionView = ref<InstanceType<typeof SongSection> | null>(null)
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
const reading = shallowRef(false)
const mixerOpen = ref(false)
const showHands = ref(true)
const showNav = ref(true)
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
let playbackSource: ReturnType<typeof startScorePlayback> | null = null
const solos = reactive<Record<string, string>>({})
const excluded = reactive<Record<string, string>>({})
const levels = computed(() => mixerLevels(songStore.sectionLibrary, solos, excluded))
watch(isMobileViewport, mobile => {
	if (!mobile) for (const id of Object.keys(excluded)) delete excluded[id]
})
watch(levels, next => playbackSource?.setLevels(next))
let playbackStartedAtSec = 0
let playbackDurationMs = 0
let playbackAnimationFrame = 0
let playbackRunId = 0
let playbackBlocks: PlaybackBlock[] = []
let activePlaybackBlockKey = ''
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
const printing = ref(false)
function preparePrint() { printing.value = true }
function endPrint() { printing.value = false }

const printShareUrl = ref<string | undefined>(undefined)
const printQrDataUrl = ref<string | undefined>(undefined)

const currentSongSnapshot = computed(() => serializeSongSnapshot())
// The guided tour runs on its own practice score: nothing written there is saved or kept as a draft.
const practising = ref(false)
const hasUnsavedChanges = computed(() => !practising.value && persistedSongSnapshot.value !== currentSongSnapshot.value)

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

// Says why the chosen reading colours are not on screen, instead of doing nothing.
const colorNote = computed(() => {
	if (songStore.colorBy === 'none' || !selectedSection.value) return undefined
	if (songStore.colorBy === 'hands' && !selectedSection.value.instruments.some(({ sticking }) => sticking && Object.keys(sticking).length)) return 'Este corte no tiene manos escritas: añádelas en Digitación o elige Golpes.'
	return reading.value ? undefined : 'Los colores se ven en Leer.'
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

function moveBlock(index: number, direction: -1 | 1) {
	const target = index + direction
	const blocks = songStore.arrangement
	if (!blocks[index] || !blocks[target]) return
	if (playing.value) pause()
	const [block] = blocks.splice(index, 1)
	blocks.splice(target, 0, block)
	selectedArrangementItemId.value = block.id
	selectSection(block.sectionId)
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

	if (playing.value) pause()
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

	if (mobileActivePanel.value !== panel) window.scrollTo(0, 0)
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
	// Scrolling the desktop sidebar also scrolls the score away from its active note.
	if (!isMobileViewport.value || activeSidebarPanel.value !== 'composition') return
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

	const isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches

	isMobileViewport.value = isMobileScreen()
	isLandscapeOrientation.value = (isTouchDevice || window.innerHeight <= 500) && window.matchMedia('(orientation: landscape)').matches

	if (isMobileLandscape.value) {
		mobileActivePanel.value = 'editor'
	}

	if (!isMobileLandscape.value) {
		mobileSidePanelOpen.value = false
	}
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

	preparePrint()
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
	reading.value = false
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

				delete instrument.sticking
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

		const repeats = normalizeCompositionAudioRepeats(arrangementItem.repeats)

		for (let repeatIndex = 0; repeatIndex < repeats; repeatIndex++) {
			const { fromMs, toMs } = getSectionWindow(section, songStore.bpm, repeatIndex, repeats)
			blocks.push({
				key: `${arrangementItem.id}:${repeatIndex}`,
				arrangementItemId: arrangementItem.id,
				sectionId: arrangementItem.sectionId,
				startMs: currentTimeMs,
				endMs: currentTimeMs + toMs - fromMs,
				fromMs
			})
			currentTimeMs += toMs - fromMs
		}
	}

	return blocks
}

function stopPlaybackSource() {
	playbackSource?.stop()
	playbackSource = null
}

function cancelPlaybackAnimationFrame() {
	if (!playbackAnimationFrame || typeof window === 'undefined') {
		return
	}

	cancelAnimationFrame(playbackAnimationFrame)
	playbackAnimationFrame = 0
}

function clearPlaybackHighlights() {
	sectionView.value?.clearPlaybackHighlights()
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

	if (sectionView.value?.idSection() === activeBlock.sectionId) {
		sectionView.value.syncPlaybackTime(playheadMs - activeBlock.startMs + activeBlock.fromMs)
	}
}

function finishPlayback() {
	cancelPlaybackAnimationFrame()
	stopPlaybackSource()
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

	const elapsedMs = playbackSource?.elapsedMs ?? 0

	const playheadMs = elapsedMs % playbackDurationMs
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
	emitAudioDebug('canvas', 'web audio unlock begin')
	// Start the audio unlock in the click handler while the worker prepares the score.
	const [{ context: audioContext, unlock: unlockResult }, score] = await Promise.all([
		startAudioContext(),
		prepareScore(songStore.arrangement, songStore.sectionLibrary, songStore.bpm, songStore, { live: true })
	])
	playbackAudioContext = audioContext
	audioContext.onstatechange = () => emitAudioDebug('canvas', 'web audio state changed', getAudioContextDiagnostics(audioContext))
	emitAudioDebug('canvas', 'web audio unlock result', unlockResult)
	if (audioContext.state !== 'running') {
		throw new Error(`AudioContext did not start: ${audioContext.state}`)
	}

	if (runId !== playbackRunId || !playing.value) {
		emitAudioDebug('canvas', 'web audio start aborted after buffer', { runId, playbackRunId, playing: playing.value })
		return
	}

	playbackSource = startScorePlayback(audioContext, score, songStore.repeat, () => {
		if (runId === playbackRunId) finishPlayback()
	}, levels.value)
	playbackStartedAtSec = playbackSource.downbeat
	syncPlaybackVisuals(0)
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
		finishPlayback()
		return
	}

	try {
		await startPlaybackWithWebAudio(runId)
	} catch (error) {
		console.error('Error playing composition:', error)
		emitAudioDebug('canvas', 'playback error', { message: error instanceof Error ? error.message : String(error) })

		if (runId === playbackRunId) {
			finishPlayback()
			toast.add({
				title: 'Error al reproducir la composición',
				description: error instanceof Error ? error.message : undefined,
				color: 'error'
			})
		}
	}
}

function stopPlaybackOnEscape(event: KeyboardEvent) {
	if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || !songStore.playing) return
	if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return
	pause()
}

function pause(fullPause = true) {
	playbackRunId++
	playing.value = false
	songStore.playing = false
	cancelPlaybackAnimationFrame()
	stopPlaybackSource()
	activePlaybackBlockKey = ''
	activeArrangementItemId.value = ''

	if (fullPause) {
		sectionView.value?.pause()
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
const { offerNews } = useNews()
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
		if (!practising.value) drafts.resumeAutosave()
	}
}

async function initializeCanvasRouteInternal(canvasRoute: CanvasRouteState) {
	practising.value = 'practica' in canvasRoute.query
	if (practising.value) {
		openPracticeScore()
		return
	}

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

	void preloadScoreSamples(songStore.sectionLibrary, songStore)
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
	// Back from the tour, the score is just as it was left.
	const fromTour = tourDraft.value === draftKey.value
	tourDraft.value = ''
	const recover = fromTour && !serverChangedSinceDraft || await requestConfirmation(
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
	if (practising.value) {
		toast.add({ title: 'Esta es la partitura de práctica', description: 'Así guardarás la tuya cuando termines el recorrido.', color: 'primary' })
		return
	}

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
	if (practising.value || isSyncingSong || !songStore.user || !drafts.hasPendingSync.value) {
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

// Guided tour (/canvas?practica, or ?practica=<step> to start there).
const tourStart = computed(() => typeof route.query.practica === 'string' ? route.query.practica : undefined)
// Where the tour was opened from, and the draft to bring back without asking.
const tourOrigin = useState('tour-origin', () => '/canvas')
const tourDraft = useState('tour-draft', () => '')

function rememberTourOrigin(to: { query: object }, from: { fullPath: string }) {
	if (!('practica' in to.query) || practising.value) return
	tourOrigin.value = from.fullPath
	tourDraft.value = hasUnsavedChanges.value ? draftKey.value : ''
}

function openPracticeScore() {
	pause()
	resetCanvasState()
	const { name, bpm, sectionLibrary, arrangement } = createPracticeScore()
	songStore.applyComposition(sectionLibrary, arrangement)
	songStore.name = name
	songStore.bpm = bpm
	void preloadScoreSamples(songStore.sectionLibrary, songStore)
	initializeSelectionState()
	markCurrentSongAsPersisted()
}

const tourProgress = computed(() => {
	const active = sectionView.value?.active
	return {
		write: JSON.stringify(active?.noteLines),
		listen: songStore.playing,
		bar: !!sectionView.value?.picked,
		layer: !!sectionView.value?.editing,
		hand: JSON.stringify(active?.sticking),
		read: reading.value
	}
})

async function prepareTour({ hands = false, reading: read = false }: TourStage) {
	pause()
	reading.value = read
	showNav.value = true
	setMobilePanel('editor')
	// Leaving Leer resets the writing tools, so they are set once that has settled.
	await nextTick()
	sectionView.value?.showTools(hands)
	await nextTick()
}

async function leaveTour(to: 'back' | 'guide' | 'score') {
	pause()
	const path = to === 'guide' ? '/guia' : to === 'back' || tourOrigin.value.startsWith('/canvas/') ? tourOrigin.value : '/canvas'
	await navigateTo(path, { replace: true })
}

onBeforeRouteUpdate(async (to, from) => {
	rememberTourOrigin(to, from)
	const canLeave = await persistDraftOrConfirmDiscard()
	if (!canLeave) {
		return false
	}

	pause()
	await initializeCanvasRoute(to)
})

onBeforeRouteLeave(async (to, from) => {
	rememberTourOrigin(to, from)
	const canLeave = await persistDraftOrConfirmDiscard()
	if (!canLeave) {
		return false
	}

	// The next page may load another score before this one is gone.
	drafts.stop()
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
	window.addEventListener('keydown', stopPlaybackOnEscape)
	window.addEventListener('resize', updateResponsiveMode)
	window.addEventListener('orientationchange', updateResponsiveMode)
	window.addEventListener('beforeunload', handleBeforeUnload)
	window.addEventListener('beforeprint', preparePrint)
	window.addEventListener('afterprint', endPrint)

	drafts.start()

	await initializeCanvasRoute(route)
	if (!practising.value && !accessError.value) offerNews()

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

const stopWatchingAudioReturn = watchAudioReturn(() => playbackAudioContext, () => !!playbackSource && playing.value, () => pause())

onBeforeUnmount(() => {
	stopWatchingAudioReturn()
	pause()
	drafts.stop()
	stopAudioDebugListener?.()
	stopAudioDebugListener = null

	if (typeof window === 'undefined') {
		return
	}

	window.removeEventListener('keydown', stopPlaybackOnEscape)
	window.removeEventListener('resize', updateResponsiveMode)
	window.removeEventListener('orientationchange', updateResponsiveMode)
	window.removeEventListener('beforeunload', handleBeforeUnload)
	window.removeEventListener('beforeprint', preparePrint)
	window.removeEventListener('afterprint', endPrint)
})



</script>

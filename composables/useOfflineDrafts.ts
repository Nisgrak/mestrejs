import { useOnline, watchDebounced } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import {
	deleteDraftFromStore,
	isDraftUsable,
	pruneDraftStore,
	readDraftFromStore,
	writeDraftToStore,
	DRAFT_FORMAT_VERSION,
	type SongDraft
} from '@/utils/drafts'
import { LAST_VERSION } from '@/utils/migrateVersions'

export type DraftSyncStatus = 'synced' | 'dirty' | 'draft-saved' | 'pending-sync' | 'offline' | 'unavailable'

export interface UseOfflineDraftsOptions {
	snapshot: ComputedRef<string>
	persistedSnapshot: Ref<string>
	draftKey: ComputedRef<string>
	getUserId: () => string | null
	getPartitureId: () => string | null
	getBaseDateUpdated: () => string | null
	onReconnectFlush: () => Promise<void>
}

export interface OfflineDrafts {
	isOnline: Readonly<Ref<boolean>>
	status: ComputedRef<DraftSyncStatus>
	hasPendingSync: Ref<boolean>
	isDraftWritePending: ComputedRef<boolean>
	isAvailable: Ref<boolean>
	start: () => void
	stop: () => void
	pauseAutosave: () => void
	resumeAutosave: () => void
	saveDraftNow: () => Promise<boolean>
	readDraft: (key: string) => Promise<SongDraft | null>
	discardDraft: (key: string) => Promise<void>
	clearCurrentDraft: () => Promise<void>
	markPendingSync: () => Promise<void>
	clearPendingSync: () => Promise<void>
}

const RECONNECT_FLUSH_DELAY_MS = 2000
const PENDING_SYNC_RETRY_INTERVAL_MS = 30000

export function useOfflineDrafts(options: UseOfflineDraftsOptions): OfflineDrafts {
	const isOnline = useOnline()
	const isAvailable = ref(true)
	const hasPendingSync = ref(false)
	const lastWrittenSnapshot = ref<string | null>(null)

	const isDirty = computed(() => options.snapshot.value !== options.persistedSnapshot.value)
	const isDraftWritePending = computed(() => isDirty.value && lastWrittenSnapshot.value !== options.snapshot.value)

	const status = computed<DraftSyncStatus>(() => {
		if (!isAvailable.value) {
			return 'unavailable'
		}

		if (hasPendingSync.value) {
			return 'pending-sync'
		}

		if (!isDirty.value) {
			return 'synced'
		}

		if (!isOnline.value) {
			return 'offline'
		}

		return isDraftWritePending.value ? 'dirty' : 'draft-saved'
	})

	function buildDraft(pendingSync: boolean): SongDraft {
		return {
			formatVersion: DRAFT_FORMAT_VERSION,
			dataVersion: LAST_VERSION,
			partitureId: options.getPartitureId(),
			snapshot: options.snapshot.value,
			savedAt: Date.now(),
			pendingSync,
			baseDateUpdated: options.getBaseDateUpdated(),
			userId: options.getUserId()
		}
	}

	function resetCurrentDraftState() {
		hasPendingSync.value = false
		lastWrittenSnapshot.value = null
	}

	async function writeCurrentDraft(): Promise<boolean> {
		try {
			if (!isDirty.value) {
				await deleteDraftFromStore(options.draftKey.value)
				resetCurrentDraftState()
				return true
			}

			await writeDraftToStore(options.draftKey.value, buildDraft(hasPendingSync.value))
			lastWrittenSnapshot.value = options.snapshot.value
			return true
		} catch {
			isAvailable.value = false
			return false
		}
	}

	async function saveDraftNow(): Promise<boolean> {
		if (import.meta.server || isAutosavePaused) {
			return false
		}

		return await writeCurrentDraft()
	}

	async function readDraft(key: string): Promise<SongDraft | null> {
		if (import.meta.server) {
			return null
		}

		try {
			const stored = await readDraftFromStore(key)

			if (!isDraftUsable(stored, options.getUserId())) {
				if (stored !== undefined) {
					await deleteDraftFromStore(key)
				}

				if (key === options.draftKey.value) {
					resetCurrentDraftState()
				}

				return null
			}

			if (key === options.draftKey.value) {
				hasPendingSync.value = stored.pendingSync
			}

			return stored
		} catch {
			isAvailable.value = false
			return null
		}
	}

	async function discardDraft(key: string): Promise<void> {
		try {
			await deleteDraftFromStore(key)
		} catch {
			isAvailable.value = false
		}

		if (key === options.draftKey.value) {
			resetCurrentDraftState()
		}
	}

	async function clearCurrentDraft(): Promise<void> {
		await discardDraft(options.draftKey.value)
	}

	async function markPendingSync(): Promise<void> {
		hasPendingSync.value = true
		await writeCurrentDraft()
	}

	async function clearPendingSync(): Promise<void> {
		hasPendingSync.value = false
		await writeCurrentDraft()
	}

	let stopHandles: Array<() => void> = []
	let reconnectFlushTimeout: ReturnType<typeof setTimeout> | null = null
	let isFlushing = false
	let isAutosavePaused = false
	// An autosave still waiting when the page is left would write whatever score is open by then under this draft's key.
	let isStopped = false

	function pauseAutosave() {
		isAutosavePaused = true
	}

	function resumeAutosave() {
		isAutosavePaused = false
	}

	function start() {
		if (import.meta.server || stopHandles.length > 0) {
			return
		}

		isStopped = false
		void pruneDraftStore()

		stopHandles.push(watchDebounced(
			options.snapshot,
			() => {
				if (isAutosavePaused || isStopped) {
					return
				}

				void writeCurrentDraft()
			},
			{ debounce: 1000, maxWait: 5000 }
		))

		const tryFlush = () => {
			if (!hasPendingSync.value || !options.getUserId() || !isOnline.value || isFlushing) {
				return
			}

			isFlushing = true
			options.onReconnectFlush().finally(() => {
				isFlushing = false
			})
		}

		stopHandles.push(watch(isOnline, (online) => {
			if (reconnectFlushTimeout) {
				clearTimeout(reconnectFlushTimeout)
				reconnectFlushTimeout = null
			}

			if (!online) {
				return
			}

			reconnectFlushTimeout = setTimeout(() => {
				reconnectFlushTimeout = null
				tryFlush()
			}, RECONNECT_FLUSH_DELAY_MS)
		}))

		// navigator.onLine no detecta redes sin salida a internet: reintento periódico como red de seguridad
		const retryInterval = setInterval(tryFlush, PENDING_SYNC_RETRY_INTERVAL_MS)
		stopHandles.push(() => clearInterval(retryInterval))

		const handleVisibilityChange = () => {
			if (document.visibilityState === 'hidden') {
				void saveDraftNow()
			}
		}
		document.addEventListener('visibilitychange', handleVisibilityChange)
		stopHandles.push(() => document.removeEventListener('visibilitychange', handleVisibilityChange))
	}

	function stop() {
		isStopped = true
		if (reconnectFlushTimeout) {
			clearTimeout(reconnectFlushTimeout)
			reconnectFlushTimeout = null
		}

		for (const stopHandle of stopHandles) {
			stopHandle()
		}
		stopHandles = []
	}

	return {
		isOnline,
		status,
		hasPendingSync,
		isDraftWritePending,
		isAvailable,
		start,
		stop,
		pauseAutosave,
		resumeAutosave,
		saveDraftNow,
		readDraft,
		discardDraft,
		clearCurrentDraft,
		markPendingSync,
		clearPendingSync
	}
}

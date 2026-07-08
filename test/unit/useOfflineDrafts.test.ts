import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { computed, ref } from 'vue'
import { useOfflineDrafts } from '../../composables/useOfflineDrafts'
import {
	DRAFT_FORMAT_VERSION,
	pruneDraftStore,
	writeDraftToStore,
	type SongDraft
} from '../../utils/drafts'
import { LAST_VERSION } from '../../utils/migrateVersions'

function makeDraft(overrides: Partial<SongDraft> = {}): SongDraft {
	return {
		formatVersion: DRAFT_FORMAT_VERSION,
		dataVersion: LAST_VERSION,
		partitureId: 'a',
		snapshot: JSON.stringify({ name: 'Test', bpm: 100, sectionLibrary: [], arrangement: [] }),
		savedAt: 1000,
		pendingSync: true,
		baseDateUpdated: null,
		userId: 'user-1',
		...overrides
	}
}

describe('useOfflineDrafts', () => {
	beforeEach(async () => {
		await pruneDraftStore(0)
	})

	it('clears pending sync when the current draft key has no usable draft', async () => {
		const snapshot = ref(makeDraft().snapshot)
		const persistedSnapshot = ref('')
		const currentPartitureId = ref('a')
		const draftKey = computed(() => `partiture:${currentPartitureId.value}`)
		const drafts = useOfflineDrafts({
			snapshot: computed(() => snapshot.value),
			persistedSnapshot,
			draftKey,
			getUserId: () => 'user-1',
			getPartitureId: () => currentPartitureId.value,
			getBaseDateUpdated: () => null,
			onReconnectFlush: async () => {}
		})

		await writeDraftToStore('partiture:a', makeDraft())
		expect(await drafts.readDraft('partiture:a')).not.toBeNull()
		expect(drafts.hasPendingSync.value).toBe(true)

		currentPartitureId.value = 'b'

		expect(await drafts.readDraft('partiture:b')).toBeNull()
		expect(drafts.hasPendingSync.value).toBe(false)
	})
})

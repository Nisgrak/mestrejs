import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
	buildDraftKey,
	DRAFT_FORMAT_VERSION,
	deleteDraftFromStore,
	hashShareParam,
	isDraftUsable,
	parseDraftSnapshot,
	pruneDraftStore,
	readDraftFromStore,
	writeDraftToStore,
	type SongDraft
} from '../../utils/drafts'
import { LAST_VERSION } from '../../utils/migrateVersions'

function makeDraft(overrides: Partial<SongDraft> = {}): SongDraft {
	return {
		formatVersion: DRAFT_FORMAT_VERSION,
		dataVersion: LAST_VERSION,
		partitureId: 'abc',
		snapshot: JSON.stringify({ name: 'Test', bpm: 100, sectionLibrary: [], arrangement: [] }),
		savedAt: 1000,
		pendingSync: false,
		baseDateUpdated: null,
		userId: 'user-1',
		...overrides
	}
}

describe('buildDraftKey', () => {
	it('builds keys by priority: share, partiture, new', () => {
		expect(buildDraftKey({ shareHash: 'h1', partitureId: 'p1' })).toBe('share:h1')
		expect(buildDraftKey({ partitureId: 'p1' })).toBe('partiture:p1')
		expect(buildDraftKey({})).toBe('new')
	})
})

describe('hashShareParam', () => {
	it('is stable and differs between inputs', () => {
		const a = hashShareParam('eyJuYW1lIjoiQSJ9')
		expect(hashShareParam('eyJuYW1lIjoiQSJ9')).toBe(a)
		expect(hashShareParam('eyJuYW1lIjoiQiJ9')).not.toBe(a)
		expect(a).toMatch(/^[0-9a-z]+$/)
	})
})

describe('isDraftUsable', () => {
	it('accepts a valid draft for the same user', () => {
		expect(isDraftUsable(makeDraft(), 'user-1')).toBe(true)
		expect(isDraftUsable(makeDraft({ userId: null }), null)).toBe(true)
	})

	it('rejects drafts from another user or session type', () => {
		expect(isDraftUsable(makeDraft(), 'user-2')).toBe(false)
		expect(isDraftUsable(makeDraft({ userId: null }), 'user-1')).toBe(false)
		expect(isDraftUsable(makeDraft(), null)).toBe(false)
	})

	it('rejects mismatched format or data versions', () => {
		expect(isDraftUsable(makeDraft({ formatVersion: 99 }), 'user-1')).toBe(false)
		expect(isDraftUsable(makeDraft({ dataVersion: LAST_VERSION + 1 }), 'user-1')).toBe(false)
	})

	it('rejects malformed values', () => {
		expect(isDraftUsable(undefined, null)).toBe(false)
		expect(isDraftUsable('not a draft', null)).toBe(false)
		expect(isDraftUsable({}, null)).toBe(false)
	})
})

describe('parseDraftSnapshot', () => {
	it('parses a valid snapshot', () => {
		const parsed = parseDraftSnapshot(makeDraft().snapshot)
		expect(parsed).not.toBeNull()
		expect(parsed?.name).toBe('Test')
		expect(parsed?.bpm).toBe(100)
	})

	it('returns null for invalid JSON or wrong shape', () => {
		expect(parseDraftSnapshot('not json')).toBeNull()
		expect(parseDraftSnapshot(JSON.stringify({ name: 'x' }))).toBeNull()
	})
})

describe('IDB draft store', () => {
	beforeEach(async () => {
		await pruneDraftStore(0)
	})

	it('writes, reads and deletes a draft', async () => {
		const draft = makeDraft()
		await writeDraftToStore('partiture:abc', draft)

		expect(await readDraftFromStore('partiture:abc')).toEqual(draft)

		await deleteDraftFromStore('partiture:abc')
		expect(await readDraftFromStore('partiture:abc')).toBeUndefined()
	})

	it('prunes the oldest drafts beyond maxEntries', async () => {
		for (let index = 0; index < 5; index++) {
			await writeDraftToStore(`partiture:${index}`, makeDraft({ savedAt: index }))
		}

		await pruneDraftStore(2)

		expect(await readDraftFromStore('partiture:0')).toBeUndefined()
		expect(await readDraftFromStore('partiture:1')).toBeUndefined()
		expect(await readDraftFromStore('partiture:2')).toBeUndefined()
		expect(await readDraftFromStore('partiture:3')).not.toBeUndefined()
		expect(await readDraftFromStore('partiture:4')).not.toBeUndefined()
	})
})

import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval'
import type { ArrangementItem, Section } from '../stores/songStore'
import { LAST_VERSION } from './migrateVersions'

export const DRAFT_FORMAT_VERSION = 1

export interface SongDraft {
	formatVersion: number
	dataVersion: number
	partitureId: string | null
	snapshot: string
	savedAt: number
	pendingSync: boolean
	baseDateUpdated: string | null
	userId: string | null
}

export interface DraftSnapshotData {
	name: string
	bpm: number
	sectionLibrary: Section[]
	arrangement: ArrangementItem[]
}

export function buildDraftKey(input: { partitureId?: string, shareHash?: string }): string {
	if (input.shareHash) {
		return `share:${input.shareHash}`
	}

	if (input.partitureId) {
		return `partiture:${input.partitureId}`
	}

	return 'new'
}

export function hashShareParam(share: string): string {
	let hash = 5381

	for (let index = 0; index < share.length; index++) {
		hash = (((hash << 5) + hash) ^ share.charCodeAt(index)) >>> 0
	}

	return hash.toString(36)
}

export function isDraftUsable(draft: unknown, currentUserId: string | null): draft is SongDraft {
	if (!draft || typeof draft !== 'object') {
		return false
	}

	const candidate = draft as Partial<SongDraft>

	return candidate.formatVersion === DRAFT_FORMAT_VERSION
		&& candidate.dataVersion === LAST_VERSION
		&& typeof candidate.snapshot === 'string'
		&& typeof candidate.savedAt === 'number'
		&& typeof candidate.pendingSync === 'boolean'
		&& (candidate.userId ?? null) === currentUserId
}

export function parseDraftSnapshot(snapshot: string): DraftSnapshotData | null {
	try {
		const parsed = JSON.parse(snapshot)

		if (!parsed || typeof parsed !== 'object'
			|| typeof parsed.name !== 'string'
			|| typeof parsed.bpm !== 'number'
			|| !Array.isArray(parsed.sectionLibrary)
			|| !Array.isArray(parsed.arrangement)) {
			return null
		}

		return parsed as DraftSnapshotData
	} catch {
		return null
	}
}

let draftStore: UseStore | null = null

function getDraftStore(): UseStore {
	if (typeof indexedDB === 'undefined') {
		throw new Error('IndexedDB is not available')
	}

	if (!draftStore) {
		draftStore = createStore('mestrejs', 'drafts')
	}

	return draftStore
}

export async function readDraftFromStore(key: string): Promise<unknown> {
	return await get(key, getDraftStore())
}

export async function writeDraftToStore(key: string, draft: SongDraft): Promise<void> {
	await set(key, draft, getDraftStore())
}

export async function deleteDraftFromStore(key: string): Promise<void> {
	await del(key, getDraftStore())
}

export async function pruneDraftStore(maxEntries = 20): Promise<void> {
	try {
		const allEntries = await entries<string, SongDraft | undefined>(getDraftStore())
		if (allEntries.length <= maxEntries) {
			return
		}

		const sortedByAge = allEntries
			.slice()
			.sort((a, b) => (a[1]?.savedAt ?? 0) - (b[1]?.savedAt ?? 0))
		const excess = sortedByAge.slice(0, allEntries.length - maxEntries)

		for (const [key] of excess) {
			await del(key, getDraftStore())
		}
	} catch {
		// prune is best-effort; storage failures are handled by the callers of read/write
	}
}

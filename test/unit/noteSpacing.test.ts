import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSongStore } from '@/stores/songStore'

const request = vi.fn()

function start() {
	setActivePinia(createPinia())
	const store = useSongStore()
	store.initNoteSpacing()
	return store
}

beforeEach(() => {
	vi.useFakeTimers()
	const data = new Map<string, string>()
	vi.stubGlobal('localStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) })
	vi.stubGlobal('$fetch', request.mockReset())
})

afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

it('restores guest spacing including zero without contacting Directus', () => {
	const store = start()
	expect(store.noteSpacing).toBe(10)
	store.noteSpacing = 0
	expect(start().noteSpacing).toBe(0)
	expect(request).not.toHaveBeenCalled()
})

it('keeps account edits separate from guest spacing across login and logout', async () => {
	request.mockResolvedValue({ settings: { noteSpacing: 21 } })
	const store = start()
	store.noteSpacing = 5
	store.user = { id: 'a' }
	await vi.advanceTimersByTimeAsync(1000)
	expect(store.noteSpacing).toBe(21)
	expect(request).toHaveBeenCalledTimes(1)
	store.noteSpacing = 23
	await vi.advanceTimersByTimeAsync(800)
	expect(request).toHaveBeenLastCalledWith('/api/user/settings', {
		method: 'PATCH', body: { settings: { noteSpacing: 23 } }
	})
	store.user = undefined
	expect(store.noteSpacing).toBe(5)
})

it('ignores a late response and cancels pending writes after logout', async () => {
	request.mockResolvedValue({ settings: { noteSpacing: 19 } })
	const store = start()
	store.noteSpacing = 7
	store.user = { id: 'a' }
	store.noteSpacing = 12
	store.user = undefined
	await vi.advanceTimersByTimeAsync(1000)
	expect(store.noteSpacing).toBe(7)
	expect(request).toHaveBeenCalledTimes(1)
})

it('recuerda la intensidad y separación del mordente en el navegador', async () => {
	const first = start()
	first.initFlamSettings()
	first.flamVolume = 65
	first.flamDelay = 32
	await vi.advanceTimersByTimeAsync(0)
	const second = start()
	second.initFlamSettings()
	expect([second.flamVolume, second.flamDelay]).toEqual([65, 32])
	expect(request).not.toHaveBeenCalled()
})

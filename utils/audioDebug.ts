export interface AudioDebugEntry {
	time: string
	scope: string
	message: string
	data?: unknown
}

const AUDIO_DEBUG_EVENT = 'mestrejs:audio-debug'

function getHashSearchParams() {
	if (typeof window === 'undefined') {
		return new URLSearchParams()
	}

	const hash = window.location.hash
	const queryIndex = hash.indexOf('?')
	return queryIndex >= 0 ? new URLSearchParams(hash.slice(queryIndex + 1)) : new URLSearchParams()
}

export function isAudioDebugEnabled() {
	if (typeof window === 'undefined') {
		return false
	}

	const searchParams = new URLSearchParams(window.location.search)
	const hashSearchParams = getHashSearchParams()
	let storageDebugEnabled = false

	try {
		storageDebugEnabled = window.localStorage.getItem('audioDebug') === '1'
	} catch {
		storageDebugEnabled = false
	}

	return searchParams.has('audioDebug') || hashSearchParams.has('audioDebug') || storageDebugEnabled
}

export function emitAudioDebug(scope: string, message: string, data?: unknown) {
	if (!isAudioDebugEnabled() || typeof window === 'undefined') {
		return
	}

	const entry: AudioDebugEntry = {
		time: new Date().toLocaleTimeString(),
		scope,
		message,
		data
	}

	console.info(`[audio:${scope}] ${message}`, data ?? '')
	window.dispatchEvent(new CustomEvent<AudioDebugEntry>(AUDIO_DEBUG_EVENT, { detail: entry }))
}

export function onAudioDebug(handler: (entry: AudioDebugEntry) => void) {
	if (typeof window === 'undefined') {
		return () => {}
	}

	const listener = (event: Event) => {
		handler((event as CustomEvent<AudioDebugEntry>).detail)
	}

	window.addEventListener(AUDIO_DEBUG_EVENT, listener)
	return () => window.removeEventListener(AUDIO_DEBUG_EVENT, listener)
}

type WebkitAudioWindow = Window & typeof globalThis & {
	webkitAudioContext?: typeof AudioContext
	webkitOfflineAudioContext?: typeof OfflineAudioContext
}

type NavigatorWithAudioSession = Navigator & {
	audioSession?: {
		type?: string
	}
}

type AudioContextWithLatency = AudioContext & {
	outputLatency?: number
}

export interface WebAudioUnlockResult {
	stateBefore: AudioContextState
	stateAfter: AudioContextState
	currentTimeBefore: number
	currentTimeAfter: number
	sampleRate: number
	baseLatency: number
	outputLatency?: number
	resumeError?: string
}

export interface AudioSessionPlaybackResult {
	supported: boolean
	ok: boolean
	previousType?: string
	currentType?: string
	requestedType: 'playback'
	error?: string
}

function getAudioSession() {
	if (typeof navigator === 'undefined') {
		return null
	}

	return (navigator as NavigatorWithAudioSession).audioSession ?? null
}

export function configurePlaybackAudioSession(): AudioSessionPlaybackResult {
	const audioSession = getAudioSession()
	if (!audioSession) {
		return {
			supported: false,
			ok: false,
			requestedType: 'playback'
		}
	}

	const previousType = audioSession.type
	try {
		audioSession.type = 'playback'
		return {
			supported: true,
			ok: audioSession.type === 'playback',
			previousType,
			currentType: audioSession.type,
			requestedType: 'playback'
		}
	} catch (error) {
		return {
			supported: true,
			ok: false,
			previousType,
			currentType: audioSession.type,
			requestedType: 'playback',
			error: error instanceof Error ? error.message : String(error)
		}
	}
}

export function createAudioContext() {
	if (typeof window === 'undefined') {
		return null
	}

	const audioWindow = window as WebkitAudioWindow
	const AudioContextConstructor = audioWindow.AudioContext || audioWindow.webkitAudioContext
	return AudioContextConstructor ? new AudioContextConstructor() : null
}

let sharedAudioContext: AudioContext | null = null

export function getSharedAudioContext() {
	if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
		return sharedAudioContext
	}

	sharedAudioContext = createAudioContext()
	return sharedAudioContext
}

export function getAudioContextDiagnostics(audioContext: AudioContext) {
	const latencyContext = audioContext as AudioContextWithLatency
	return {
		state: audioContext.state,
		currentTime: audioContext.currentTime,
		sampleRate: audioContext.sampleRate,
		baseLatency: audioContext.baseLatency,
		outputLatency: latencyContext.outputLatency
	}
}

export function createOfflineAudioContext(channels: number, length: number, sampleRate: number) {
	if (typeof window === 'undefined') {
		return null
	}

	const audioWindow = window as WebkitAudioWindow
	const OfflineAudioContextConstructor = audioWindow.OfflineAudioContext || audioWindow.webkitOfflineAudioContext
	return OfflineAudioContextConstructor ? new OfflineAudioContextConstructor(channels, length, sampleRate) : null
}

export function decodeAudioData(audioContext: BaseAudioContext, arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
	return new Promise((resolve, reject) => {
		const decodeResult = audioContext.decodeAudioData(arrayBuffer.slice(0), resolve, reject)
		if (decodeResult) {
			decodeResult.then(resolve, reject)
		}
	})
}

export async function unlockAudioContext(audioContext: AudioContext): Promise<WebAudioUnlockResult> {
	const stateBefore = audioContext.state
	const currentTimeBefore = audioContext.currentTime
	let resumeError: string | undefined

	// iOS deja el contexto en 'interrupted' (no 'suspended') al volver de otra app o al bloquear la pantalla.
	if (isStopped(audioContext)) {
		resumeError = await resumeWithin(audioContext)
	}

	const buffer = audioContext.createBuffer(1, 1, audioContext.sampleRate)
	const source = audioContext.createBufferSource()
	source.buffer = buffer
	source.connect(audioContext.destination)
	source.onended = () => {
		try {
			source.disconnect()
		} catch {
		}
	}
	source.start(0)

	const latencyContext = audioContext as AudioContextWithLatency
	return {
		stateBefore,
		stateAfter: audioContext.state,
		currentTimeBefore,
		currentTimeAfter: audioContext.currentTime,
		sampleRate: audioContext.sampleRate,
		baseLatency: audioContext.baseLatency,
		outputLatency: latencyContext.outputLatency,
		resumeError
	}
}

function isStopped(audioContext: AudioContext) {
	const state: string = audioContext.state
	return state !== 'running' && state !== 'closed'
}

// resume() puede no resolverse nunca en iOS tras una interrupción: no esperamos más de lo razonable.
async function resumeWithin(audioContext: AudioContext, ms = 1500): Promise<string | undefined> {
	try {
		await Promise.race([audioContext.resume(), new Promise(resolve => setTimeout(resolve, ms))])
	} catch (error) {
		return error instanceof Error ? error.message : String(error)
	}
}

/**
 * Devuelve un contexto de audio sonando. Si el compartido no se deja reanudar
 * (iOS tras una interrupción larga), lo sustituye por uno nuevo.
 */
export async function startAudioContext() {
	let context = getSharedAudioContext()
	if (!context) throw new Error('AudioContext is not available')
	let unlock = await unlockAudioContext(context)
	if (context.state !== 'running') {
		try {
			await context.close()
		} catch {
		}
		sharedAudioContext = null
		context = getSharedAudioContext()
		if (!context) throw new Error('AudioContext is not available')
		unlock = await unlockAudioContext(context)
	}
	return { context, unlock }
}

/**
 * Al volver a la página con la reproducción en marcha, intenta reanudar el audio.
 * Si el sistema no lo permite, detiene la reproducción para que el botón vuelva a «Reproducir».
 */
export function watchAudioReturn(getContext: () => AudioContext | null, isPlaying: () => boolean, stop: () => void) {
	if (typeof document === 'undefined') return () => {}
	const check = async () => {
		const context = getContext()
		if (document.visibilityState !== 'visible' || !context || !isPlaying() || !isStopped(context)) return
		await resumeWithin(context, 1000)
		if (isPlaying() && context.state !== 'running') stop()
	}
	document.addEventListener('visibilitychange', check)
	window.addEventListener('pageshow', check)
	return () => {
		document.removeEventListener('visibilitychange', check)
		window.removeEventListener('pageshow', check)
	}
}

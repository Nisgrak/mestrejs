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

	if (audioContext.state === 'suspended') {
		try {
			await audioContext.resume()
		} catch (error) {
			resumeError = error instanceof Error ? error.message : String(error)
		}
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

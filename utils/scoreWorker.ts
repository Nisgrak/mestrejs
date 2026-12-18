import { runMixJob, type MixJob, type Stroke } from './scoreMix'

type Result = ReturnType<typeof runMixJob>
let worker: Worker | undefined
let unavailable = false
let serial = 0
const pending = new Map<number, { job: MixJob, resolve: (value: Result) => void, reject: (reason: unknown) => void }>()

function fallback() {
	unavailable = true
	worker?.terminate()
	worker = undefined
	for (const { job, resolve, reject } of pending.values()) {
		try { resolve(runMixJob(job)) } catch (error) { reject(error) }
	}
	pending.clear()
}

export function mixInWorker(job: Extract<MixJob, { type: 'compile' }>): Promise<Stroke[][]>
export function mixInWorker(job: Exclude<MixJob, { type: 'compile' }>): Promise<Float32Array>
export async function mixInWorker(job: MixJob): Promise<Result> {
	if (unavailable || typeof Worker === 'undefined') return runMixJob(job)
	if (!worker) {
		try {
			worker = new Worker(new URL('../workers/score.worker.ts', import.meta.url), { type: 'module' })
			worker.onmessage = ({ data }) => {
				pending.get(data.id)?.resolve(data.result)
				pending.delete(data.id)
			}
			worker.onerror = worker.onmessageerror = fallback
		} catch {
			fallback()
			return runMixJob(job)
		}
	}
	return new Promise((resolve, reject) => {
		const id = ++serial
		pending.set(id, { job, resolve, reject })
		try { worker!.postMessage({ id, job }) } catch { fallback() }
	})
}

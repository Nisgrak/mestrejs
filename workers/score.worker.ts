import { runMixJob, type MixJob } from '../utils/scoreMix'

self.onmessage = ({ data }: MessageEvent<{ id: number, job: MixJob }>) => {
	const result = runMixJob(data.job)
	self.postMessage({ id: data.id, result }, { transfer: result instanceof Float32Array ? [result.buffer] : [] })
}

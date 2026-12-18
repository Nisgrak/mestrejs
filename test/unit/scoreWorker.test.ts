import { afterEach, expect, it, vi } from 'vitest'

class TestWorker {
	static instances: TestWorker[] = []
	constructor() { TestWorker.instances.push(this) }
	postMessage = vi.fn<(message: { id: number }) => void>()
	terminate = vi.fn()
	onerror!: () => void
	onmessageerror!: () => void
	onmessage!: (event: { data: { id: number, result: Float32Array } }) => void
}

afterEach(() => {
	vi.unstubAllGlobals()
	vi.resetModules()
	TestWorker.instances = []
})

function stereo() {
	return { type: 'mono' as const, left: Float32Array.of(1, -.5), right: Float32Array.of(-1, 1) }
}

it('asocia cada resultado a su solicitud aunque llegue en orden inverso', async () => {
	vi.stubGlobal('Worker', TestWorker)
	const { mixInWorker } = await import('@/utils/scoreWorker')
	const a = mixInWorker(stereo())
	const b = mixInWorker(stereo())
	const [worker] = TestWorker.instances
	const [[first], [second]] = worker.postMessage.mock.calls
	worker.onmessage({ data: { id: second.id, result: Float32Array.of(2) } })
	worker.onmessage({ data: { id: first.id, result: Float32Array.of(1) } })
	expect(await Promise.all([a, b])).toEqual([Float32Array.of(1), Float32Array.of(2)])
})

it.each(['onerror', 'onmessageerror'] as const)('recupera todos los trabajos tras %s y deja de usar el worker', async failure => {
	vi.stubGlobal('Worker', TestWorker)
	const { mixInWorker } = await import('@/utils/scoreWorker')
	const job = stereo()
	const a = mixInWorker(job)
	const b = mixInWorker({ type: 'render', duration: 1, events: [{ time: 0, url: 'a', volume: .5 }],
		samples: new Map([['a', Float32Array.of(1, -1)]]) })
	const [worker] = TestWorker.instances
	worker[failure]()
	expect(await a).toEqual(Float32Array.of(0, .25))
	expect(job).toEqual(stereo())
	expect((await b).slice(0, 3)).toEqual(Float32Array.of(.5, -.5, 0))
	expect(worker.terminate).toHaveBeenCalledOnce()
	expect(await mixInWorker(stereo())).toEqual(Float32Array.of(0, .25))
	expect(TestWorker.instances).toHaveLength(1)
	expect(worker.postMessage).toHaveBeenCalledTimes(2)
})

it('recupera también las solicitudes anteriores si falla la clonación de datos', async () => {
	vi.stubGlobal('Worker', TestWorker)
	const { mixInWorker } = await import('@/utils/scoreWorker')
	const pending = mixInWorker(stereo())
	TestWorker.instances[0].postMessage.mockImplementationOnce(() => { throw new DOMException('DataCloneError') })
	const second = mixInWorker({ type: 'mono', left: Float32Array.of(.5) })
	expect(await Promise.all([pending, second])).toEqual([Float32Array.of(0, .25), Float32Array.of(.5)])
})

it('mezcla localmente cuando el navegador bloquea la creación del worker', async () => {
	vi.stubGlobal('Worker', class { constructor() { throw new DOMException('SecurityError') } })
	const { mixInWorker } = await import('@/utils/scoreWorker')
	expect(await mixInWorker(stereo())).toEqual(Float32Array.of(0, .25))
})

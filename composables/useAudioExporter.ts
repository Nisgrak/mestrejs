import { ref } from 'vue'
import type { ArrangementItem, Section } from '@/stores/songStore'
import { prepareScore } from '@/utils/compositionAudio'

async function exportMp3(score: Awaited<ReturnType<typeof prepareScore>>): Promise<Blob> {
	if (typeof Worker !== 'undefined') {
		let encoder: Worker | undefined
		try {
			encoder = new Worker(new URL('../workers/mp3.worker.ts', import.meta.url), { type: 'module' })
			const worker = encoder
			return await new Promise<Blob>((resolve, reject) => {
				worker.onmessage = ({ data }) => resolve(data)
				worker.onerror = worker.onmessageerror = reject
				worker.postMessage(score)
			})
		} catch {
			// Some browsers or content policies disallow module workers.
		} finally {
			encoder?.terminate()
		}
	}
	const { encodeToMp3 } = await import('../utils/mp3')
	return encodeToMp3(score)
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement('a')
	a.href = url
	a.download = filename
	a.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useAudioExporter() {
	const isExporting = ref(false)
	const songStore = useSongStore()

	async function exportComposition(arrangement: ArrangementItem[], sectionLibrary: Section[], bpm: number, songName: string) {
		isExporting.value = true

		try {
			const score = await prepareScore(arrangement, sectionLibrary, bpm, songStore)
			const blob = await exportMp3(score)
			const filename = `${songName || 'composicion'}.mp3`
			downloadBlob(blob, filename)
		} finally {
			isExporting.value = false
		}
	}

	return { exportComposition, isExporting }
}

import { expect, it } from 'vitest'
import { mergeRects, placeCard, shadePath, tourSteps } from '@/utils/tour'
import { createDemoSection, createPracticeScore } from '@/utils/practiceScore'
import { hitKeys } from '@/utils/sticking'

const screen = { width: 390, height: 780 }
const card = { width: 360, height: 260 }

it('une las casillas vecinas en un solo hueco y separa las filas', () => {
	const cell = (left: number, top: number) => ({ left, top, right: left + 40, bottom: top + 40 })
	expect(mergeRects([cell(0, 0), cell(50, 0), cell(100, 0), cell(0, 200)], 6)).toEqual([
		{ left: -6, top: -6, right: 146, bottom: 46 }, { left: -6, top: 194, right: 46, bottom: 246 }
	])
	expect(mergeRects([{ left: 5, top: 5, right: 5, bottom: 5 }], 6)).toEqual([])
})

it('coloca la tarjeta dentro de la pantalla y sin tapar lo señalado si hay sitio', () => {
	for (const hole of [{ left: 10, top: 60, right: 380, bottom: 200 }, { left: 0, top: 720, right: 390, bottom: 780 }, { left: 340, top: 0, right: 390, bottom: 50 }]) {
		const { left, top } = placeCard([hole], card, screen)
		expect(left).toBeGreaterThanOrEqual(12)
		expect(left + card.width).toBeLessThanOrEqual(screen.width - 12)
		expect(top).toBeGreaterThanOrEqual(12)
		expect(top + card.height).toBeLessThanOrEqual(screen.height - 12)
		expect(top >= hole.bottom || top + card.height <= hole.top).toBe(true)
	}
	expect(placeCard([], card, screen)).toEqual({ left: 15, top: 260 })
})

it('dibuja un hueco por zona señalada', () => {
	expect(shadePath(100, 100, []).match(/M/g)).toHaveLength(1)
	expect(shadePath(100, 100, [{ left: 0, top: 0, right: 10, bottom: 10 }, { left: 20, top: 0, right: 30, bottom: 10 }]).match(/M/g)).toHaveLength(3)
})

it('la partitura de práctica deja casillas y manos por escribir', () => {
	const { sectionLibrary, arrangement } = createPracticeScore()
	const [caixa] = sectionLibrary[0].instruments
	expect(caixa.noteLines[0].at(-1)).toEqual([0, 0, 0, 0])
	const hits = hitKeys(caixa)
	expect(Object.keys(caixa.sticking!)).toEqual(hits.slice(0, -3))
	expect(arrangement.every(({ sectionId }) => sectionLibrary.some(({ id }) => id === sectionId))).toBe(true)
	for (const { instruments } of [...sectionLibrary, createDemoSection('golpes'), createDemoSection('digitacion'), createDemoSection('compases')]) {
		for (const { noteLines } of instruments) for (const line of noteLines) expect(line.map(group => group.length)).toEqual([4, 4, 4, 4])
	}
	expect(new Set(tourSteps.map(({ id }) => id)).size).toBe(tourSteps.length)
})

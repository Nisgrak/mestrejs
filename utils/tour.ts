export type Rect = { left: number, top: number, right: number, bottom: number }

/** What the editor shows when a step opens. */
export type TourStage = { reading?: boolean, hands?: boolean }

export type TourTask = 'write' | 'listen' | 'bar' | 'layer' | 'hand' | 'read'

export type TourStep = {
	id: string
	title: string
	text: string
	// Selectors, in order of preference per group: each group lights up its first visible match.
	targets: string[][]
	stage?: TourStage
	task?: { id: TourTask, text: string, done: string }
	isNew?: boolean
}

export const tourSteps: TourStep[] = [
	{
		id: 'golpes',
		title: 'Escribe un golpe',
		text: 'Cada casilla es un momento del pulso. Al tocarla cambia de golpe y, tras el último, vuelve al silencio.',
		// The pulse left empty in the practice score.
		targets: [['.section .score-group.marked[data-group="0-3"]']],
		task: { id: 'write', text: 'Toca una de estas casillas vacías.', done: 'Golpe escrito.' }
	},
	{
		id: 'escuchar',
		title: 'Escúchalo',
		text: 'Este botón reproduce solo este corte. El de la barra de arriba reproduce la canción entera.',
		targets: [['[data-tour="play-section"]']],
		task: { id: 'listen', text: 'Pulsa reproducir.', done: 'Está sonando. Pulsa otra vez para parar.' }
	},
	{
		id: 'modos',
		title: 'Tres formas de escribir',
		text: 'Cíclico cambia el golpe con cada toque. Pincel repite el golpe que elijas, también arrastrando. Dividir mete varios golpes en una casilla.',
		targets: [['.section .write-modes']]
	},
	{
		id: 'compases',
		title: 'Repite y ordena compases',
		text: 'El número de cada compás abre sus opciones: repetirlo, duplicarlo, borrarlo o cambiarlo a 2/4, 5/4…',
		targets: [['.section button.bar-number'], ['.section .bar-tools']],
		task: { id: 'bar', text: 'Toca el número del compás.', done: 'Aquí tienes sus opciones.' },
		isNew: true
	},
	{
		id: 'digitacion',
		title: 'Escribe las manos',
		text: 'En Digitación indicas con qué mano se toca cada golpe. Los golpes no cambian.',
		targets: [['.section .score-layer']],
		task: { id: 'layer', text: 'Entra en Digitación.', done: 'Ahora ves la mano de cada golpe.' },
		isNew: true
	},
	{
		id: 'manos',
		title: 'Izquierda o derecha',
		text: 'Al asignar una mano se pasa solo al siguiente golpe sin mano. Flam añade el golpe de adorno y la varita completa el resto.',
		targets: [['.section .hand-pass', '.section .sticking-editor'], ['.section .score-group:has(.selected-hit)']],
		stage: { hands: true },
		task: { id: 'hand', text: 'Pulsa I o D para el golpe marcado.', done: 'Mano asignada.' },
		isNew: true
	},
	{
		id: 'leer',
		title: 'Lee sin tocar nada por error',
		text: 'En Leer desaparecen las herramientas y los toques no cambian los golpes. Los colores distinguen las manos o los tipos de golpe: se eligen en Vista.',
		targets: [['.section .mode-action', '[data-playback-toolbar] .score-modes']],
		task: { id: 'read', text: 'Pulsa Leer.', done: 'Así se ve para ensayar.' },
		isNew: true
	},
	{
		id: 'composicion',
		title: 'Monta la canción',
		text: 'Una canción se hace con cortes. En Cortes los creas y en Composición eliges el orden y cuántas veces suena cada uno.',
		targets: [['[data-playback-nav]', 'aside:not([inert])', '[data-tour="side-panel"]']]
	},
	{
		id: 'guardar',
		title: 'Guarda y comparte',
		text: 'Guardar crea la partitura y copia su enlace para enviarlo. Con una cuenta la tendrás siempre en Partituras y podrás seguir editándola.',
		targets: [['[data-tour="save"]']]
	}
]

const isEmpty = (rect: Rect) => rect.right - rect.left < 1 || rect.bottom - rect.top < 1
const touch = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
const join = (a: Rect, b: Rect): Rect => ({
	left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom)
})

/** Pads the rects and joins the ones that then touch, so neighbouring cells share one hole. */
export function mergeRects(rects: Rect[], pad: number): Rect[] {
	const merged: Rect[] = []
	for (const rect of rects) {
		if (isEmpty(rect)) continue
		let next: Rect = { left: rect.left - pad, top: rect.top - pad, right: rect.right + pad, bottom: rect.bottom + pad }
		for (let i = merged.findIndex(other => touch(other, next)); i >= 0; i = merged.findIndex(other => touch(other, next))) {
			next = join(next, merged.splice(i, 1)[0])
		}
		merged.push(next)
	}
	return merged
}

/** Path of a full-screen shade with rounded holes. Holes run the other way round, so `nonzero` leaves them out. */
export function shadePath(width: number, height: number, holes: Rect[], radius = 10) {
	return `M0 0H${width}V${height}H0Z` + holes.map(({ left, top, right, bottom }) => {
		const r = Math.max(0, Math.min(radius, (right - left) / 2, (bottom - top) / 2))
		return `M${left + r} ${top}A${r} ${r} 0 0 0 ${left} ${top + r}V${bottom - r}A${r} ${r} 0 0 0 ${left + r} ${bottom}`
			+ `H${right - r}A${r} ${r} 0 0 0 ${right} ${bottom - r}V${top + r}A${r} ${r} 0 0 0 ${right - r} ${top}Z`
	}).join('')
}

/** Where the card covers the highlighted parts the least: below, above, beside, or in a corner. */
export function placeCard(holes: Rect[], card: { width: number, height: number }, screen: { width: number, height: number }, margin = 12) {
	const maxLeft = Math.max(margin, screen.width - card.width - margin)
	const maxTop = Math.max(margin, screen.height - card.height - margin)
	if (!holes.length) return { left: Math.max(margin, (screen.width - card.width) / 2), top: Math.max(margin, (screen.height - card.height) / 2) }
	const all = holes.reduce(join)
	const center = (all.left + all.right - card.width) / 2
	const middle = (all.top + all.bottom - card.height) / 2
	const options = [
		[center, all.bottom + margin], [center, all.top - card.height - margin],
		[all.right + margin, middle], [all.left - card.width - margin, middle],
		...holes.map(hole => [center, hole.bottom + margin]),
		[maxLeft, maxTop], [margin, maxTop], [maxLeft, margin], [margin, margin]
	].map(([left, top]) => ({ left: Math.min(maxLeft, Math.max(margin, left)), top: Math.min(maxTop, Math.max(margin, top)) }))
	const covered = ({ left, top }: { left: number, top: number }) => holes.reduce((sum, hole) => sum
		+ Math.max(0, Math.min(hole.right, left + card.width) - Math.max(hole.left, left))
		* Math.max(0, Math.min(hole.bottom, top + card.height) - Math.max(hole.top, top)), 0)
	return options.reduce((best, option) => covered(option) < covered(best) - 1 ? option : best)
}

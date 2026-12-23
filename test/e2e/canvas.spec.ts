import { AxeBuilder } from '@axe-core/playwright'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const id = '00000000-0000-4000-8000-000000000001'

async function openScore(page: Page, rows: number[], lastGroup: (number | number[])[] = [0, 0, 1, 2], instrument = { type: 0, alias: 'Alfaia' }) {
	const song = rows.map((lines, index) => ({
		id: String(index + 1), name: `Parte ${index + 1}`,
		beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 },
		instruments: [{
			id: `track-${index}`, ...instrument, lines, vol: 1,
			noteLines: Array.from({ length: lines }, () => [
				[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], lastGroup
			])
		}]
	}))
	await page.route('**/api/partitures/' + id, route => route.fulfill({
		json: { id, version: 4, name: 'Ensayo', bpm: 90, song, visibility: 'public', can_manage: false }
	}))
	await page.goto('/canvas/' + id)
	await expect(page.locator('.note')).toHaveCount(rows[0] * 16)
	return (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
}

test('la canción larga programa el audio sin montar las demás secciones ni la impresión', { tag: '@mobile' }, async ({ page }) => {
	const button = await openScore(page, [7, 3, 1, 3, 1, 1, 20, 20, 13, 14, 2, 1, 1, 11, 4])
	await expect(page.locator('.print-note')).toHaveCount(0)
	await page.evaluate(() => {
		document.addEventListener('click', () => performance.mark('play'), { capture: true, once: true })
		const start = AudioBufferSourceNode.prototype.start
		AudioBufferSourceNode.prototype.start = function (...args) {
			if (this.buffer && this.buffer.duration > .001) {
				document.body.dataset.startup ??= String(performance.measure('startup', 'play').duration)
				document.body.dataset.firstHit ??= String(Number(args[0]) - this.context.currentTime)
			}
			return start.apply(this, args)
		}
	})
	await button('Reproducir canción').click()
	await expect(page.locator('body')).toHaveAttribute('data-first-hit', /.+/)
	const startup = Number(await page.locator('body').getAttribute('data-startup'))
	await test.info().attach('Tiempo hasta programar el primer golpe', { body: startup + ' ms' })
	expect(startup).toBeLessThan(2000)
	const delay = Number(await page.locator('body').getAttribute('data-first-hit'))
	// 14 silencios de semicorchea a 90 bpm antes del primer golpe.
	expect(delay).toBeCloseTo(14 * 60 / 90 / 4 + .04, 1)
	await button('Parar reproducción').click()
	await expect(button('Reproducir canción')).toBeVisible()
})

test('alterna, invierte e imprime las manos y el mordente sin marcar silencios', async ({ page, browserName }) => {
	const button = await openScore(page, [1, 1])
	await button('Digitación').click()
	await button('Pincel').click()
	await expect(page.getByRole('button', { name: /^Flam/ })).toBeDisabled()
	await button('Acciones para todo el instrumento').click()
	await page.getByRole('menuitem', {name:'Generar D–I–D–I'}).click()
	await button('Acciones para todo el instrumento').click()
	await page.getByRole('menuitem', {name:'Intercambiar izquierda y derecha'}).click()
	await expect(page.getByRole('button', { name: /^Flam/ })).toBeDisabled()
	await expect(page.locator('.note button b')).toHaveText(['I', 'D'])
	await button('I · Izquierda').click()
	await page.getByRole('button', { name: /^Flam/ }).click()
	await page.locator('.note button').first().click()
	await expect(button('dI · Izquierda con flam')).toHaveAttribute('aria-pressed', 'true')
	await button('Golpes').click()
	await page.evaluate(() => {
		window.print = () => { document.body.dataset.printTitle = document.title }
	})
	await button('Más opciones').click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	await expect(page.locator('body')).toHaveAttribute('data-print-title', 'Ensayo')
	await expect(page.locator('.print-note')).toHaveCount(32)
	await expect(page.locator('.print-hit small').filter({ hasText: /\S/ })).toHaveText(['dI', 'D'])
	await page.emulateMedia({ media: 'print' })
	await expect(page.locator('.print-note').first()).toBeVisible()
	if (browserName === 'chromium') {
		const pdf = await page.pdf({ format: 'A4' })
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
	} else {
		// Playwright solo genera el archivo PDF en Chromium.
		await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
	}
	await page.emulateMedia({ media: 'screen' })
	await expect(page.locator('.print-note')).toHaveCount(0)
})

test('descarga un MP3 reproducible que respeta los silencios iniciales', async ({ page }) => {
	const button = await openScore(page, [1])
	await button('Más opciones').click()
	const downloading = page.waitForEvent('download')
	await page.getByText('Descargar MP3', { exact: true }).last().click()
	const download = await downloading
	expect(download.suggestedFilename()).toMatch(/\.mp3$/i)
	const bytes = await readFile(await download.path())
	const audio = await page.evaluate(async base64 => {
		const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
		const context = new OfflineAudioContext(1, 1, 44100)
		const buffer = await context.decodeAudioData(data.buffer)
		const firstHit = buffer.getChannelData(0).findIndex(value => Math.abs(value) > .01)
		return { duration: buffer.duration, onset: firstHit / buffer.sampleRate }
	}, bytes.toString('base64'))
	// El codificador MP3 añade algo de relleno al inicio y al final.
	expect(Math.abs(audio.duration - 4 * 60 / 90)).toBeLessThan(.1)
	expect(Math.abs(audio.onset - 14 * 60 / 90 / 4)).toBeLessThan(.1)
})

test('edita la digitación con teclado y comprueba la accesibilidad de sus controles', async ({ page, browserName }) => {
	// Con la configuración predeterminada de macOS, WebKit incluye botones al usar Opción + Tab.
	const nextControl = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'
	const button = await openScore(page, [1])
	await button('Digitación').click()
	await button('Pincel').focus()
	await page.keyboard.press('Enter')
	await button('I · Izquierda').focus()
	await expect(button('I · Izquierda')).toBeFocused()
	await page.keyboard.press('Space')
	await expect(button('I · Izquierda')).toHaveAttribute('aria-pressed', 'true')
	await page.keyboard.press(nextControl)
	await expect(button('D · Derecha')).toBeFocused()
	await page.keyboard.press(nextControl)
	await expect(page.getByRole('button', { name: /^Flam/ })).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(page.getByRole('button', { name: /^Flam/ })).toHaveAttribute('aria-pressed', 'true')
	const audit = await new AxeBuilder({ page }).include('.sticking-editor').analyze()
	expect(audit.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(n => n.target) }))).toEqual([])
})

test('guarda una copia y vuelve a abrirla en otra pestaña sin depender del borrador', async ({ page, context }) => {
	const button = await openScore(page, [1])
	const copy = '00000000-0000-4000-8000-000000000002'
	await page.route('**/items/partiture/**', route => route.fulfill({ json: { data: { date_updated: null } } }))
	await page.route('**/api/partitures', async route => {
		const saved = route.request().postDataJSON()
		await context.route('**/api/partitures/' + copy, read => read.fulfill({ json: { ...saved, id: copy } }))
		await route.fulfill({ json: { id: copy } })
	})
	await button('Digitación').click()
	await button('Pincel').click()
	await button('I · Izquierda').click()
	await page.getByRole('button', { name: /^Flam/ }).click()
	await page.locator('.note button').first().click()
	await button('Golpes').click()
	const saving = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/partitures'))
	await button('Guardar canción').click()
	await button('Confirmar').click()
	const saved = (await saving).postDataJSON()
	expect(saved.sectionLibrary[0].instruments[0].sticking).toEqual({ '0:3:2:0': 'dI' })
	await expect(page).toHaveURL(new RegExp('/canvas/' + copy + '$'))
	await page.close()
	const reopened = await context.newPage()
	await reopened.goto('/canvas/' + copy)
	await reopened.getByRole('button', { name: 'Digitación', exact: true }).click()
	await reopened.getByRole('button', { name: 'Pincel', exact: true }).click()
	await expect(reopened.getByRole('button', {name:'Flam', exact:true})).toBeDisabled()
	await reopened.locator('.note button').first().click()
	await expect(reopened.locator('.note button b')).toHaveText(['dI', '·'])
	await expect(reopened.getByRole('button', {name:'Flam', exact:true})).toBeDisabled()
})

test('el reloj de audio se recupera tras una suspensión y permite detener la canción', { tag: '@mobile' }, async ({ page, context }) => {
	const button = await openScore(page, [4])
	await page.evaluate(() => {
		const create = AudioContext.prototype.createBufferSource
		AudioContext.prototype.createBufferSource = function () {
			Object.assign(window, { playbackContext: this })
			return create.call(this)
		}
	})
	await button('Reproducir canción').click()
	await page.waitForFunction(() => 'playbackContext' in window)
	const audio = await page.evaluateHandle(() => (window as Window & typeof globalThis & { playbackContext: AudioContext }).playbackContext)
	await audio.evaluate(c => c.suspend())
	expect(await audio.evaluate(c => c.state)).toBe('suspended')
	const frozen = await audio.evaluate(c => c.currentTime)
	const other = await context.newPage()
	await other.bringToFront()
	await page.bringToFront()
	await other.close()
	expect(await audio.evaluate(c => c.currentTime)).toBe(frozen)
	await audio.evaluate(c => c.resume())
	await expect.poll(() => audio.evaluate(c => c.currentTime)).toBeGreaterThan(frozen)
	await button('Parar reproducción').click()
	await expect(button('Reproducir canción')).toBeVisible()
})

test('el PDF multipágina mantiene cada pareja de manos en su fila y dentro del papel', { tag: '@pdf' }, async ({ page }) => {
	const button = await openScore(page, [36])
	await button('Digitación').click()
	await button('Pincel').click()
	await button('Acciones para todo el instrumento').click()
	await page.getByRole('menuitem', {name:'Generar D–I–D–I'}).click()
	await button('Golpes').click()
	await page.evaluate(() => { window.print = () => {} })
	await button('Más opciones').click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	await expect(page.locator('.print-line')).toHaveCount(36)
	const pdf = await page.pdf({ format: 'A4', printBackground: true })
	await test.info().attach('Partitura A4', { body: pdf, contentType: 'application/pdf' })
	const xml = execFileSync('pdftotext', ['-bbox', '-', '-'], { input: pdf, encoding: 'utf8' })
	const pages = await page.evaluate(source => {
		const doc = new DOMParser().parseFromString(source, 'application/xml')
		return Array.from(doc.querySelectorAll('page'), sheet => ({
			width: Number(sheet.getAttribute('width')),
			height: Number(sheet.getAttribute('height')),
			words: Array.from(sheet.querySelectorAll('word'), word => ({
				text: word.textContent,
				left: Number(word.getAttribute('xMin')), right: Number(word.getAttribute('xMax')),
				top: Number(word.getAttribute('yMin')), bottom: Number(word.getAttribute('yMax'))
			}))
		}))
	}, xml)
	expect(pages.length).toBeGreaterThan(1)
	let rows = 0
	for (const { words, width, height } of pages) {
		// La leyenda también contiene D e I. Los dos golpes están en las últimas columnas.
		const hands = words.filter(w => w.left > width / 2 && (w.text === 'D' || w.text === 'I'))
		const hits = words.filter(w => w.text === 'X')
		expect(hands.length).toBeGreaterThan(0)
		expect(hands.length).toBe(2 * hits.length)
		let previousBottom = 0
		for (const hit of hits.sort((a, b) => a.top - b.top)) {
			const pair = hands.filter(hand => hand.top >= hit.bottom && hand.top < hit.bottom + 10)
				.sort((a, b) => a.left - b.left)
			expect(pair.map(h => h.text)).toEqual(['D', 'I'])
			expect(hit.top).toBeGreaterThan(previousBottom)
			expect(pair[0].left).toBeGreaterThan(0)
			expect(pair[0].right).toBeLessThan(pair[1].left)
			expect(pair[1].right).toBeLessThan(width)
			previousBottom = Math.max(...pair.map(h => h.bottom))
			expect(previousBottom).toBeLessThan(height)
			rows++
		}
	}
	expect(rows).toBe(36)
})

test('pinta varios golpes sin tocar silencios ni modificar otras subdivisiones', { tag: '@mobile' }, async ({ page, isMobile }) => {
	const button = await openScore(page, [1], [1, 0, [1, 0, 2], 2])
	await button('Digitación').click()
	await button('Pincel').click()
	const hits = page.locator('.note button')
	const marks = hits.locator('b')
	const touch = (index: number) => isMobile ? hits.nth(index).tap() : hits.nth(index).click()
	await button('D · Derecha').click()
	await expect(marks).toHaveText(['·', '·', '·', '·'])
	await touch(1)
	await touch(3)
	await page.locator('.note').nth(13).click()
	await expect(marks).toHaveText(['·', 'D', '·', 'D'])
	await button('I · Izquierda').click()
	await touch(2)
	await page.getByRole('button', { name: /^Flam/ }).click()
	await touch(0)
	await expect(marks).toHaveText(['dI', 'D', 'I', 'D'])
	await page.getByRole('button', { name: /^Flam/ }).click()
	await button('D · Derecha').click()
	await touch(0)
	await expect(marks).toHaveText(['D', 'D', 'I', 'D'])
	await button('Borrador').click()
	await touch(1)
	await touch(3)
	await expect(marks).toHaveText(['D', '·', 'I', '·'])
	await button('Golpes').click()
	await button('Digitación').click()
	await button('Pincel').click()
	await touch(0)
	await expect(marks).toHaveText(['D', '·', 'I', '·'])
	await expect(button('Seleccionar')).toHaveCount(0)
	await button('I · Izquierda').click()
	await expect(marks).toHaveText(['D', '·', 'I', '·'])
	await page.getByRole('button', { name: /^Flam/ }).click()
	await touch(0)
	await touch(2)
	await expect(marks).toHaveText(['dI', '·', 'dI', '·'])
	await button('Acciones para todo el instrumento').click()
	await page.getByRole('menuitem', {name:'Generar I–D–I–D'}).click()
	await expect(marks).toHaveText(['dI', 'D', 'dI', 'D'])
	await button('Deshacer').click()
	await expect(marks).toHaveText(['dI', '·', 'dI', '·'])
})

test('arrastra la mano activa sobre varios golpes con el ratón', async ({ page }) => {
	const button = await openScore(page, [1], [1, 2, 1, 2])
	await button('Digitación').click()
	await button('Pincel').click()
	await button('I · Izquierda').click()
	const hits = page.locator('.note button')
	await hits.first().hover()
	await page.mouse.down()
	await hits.nth(1).hover()
	await hits.nth(2).hover()
	await page.mouse.up()
	await hits.last().hover()
	await expect(hits.locator('b')).toHaveText(['I', 'I', 'I', '·'])
})

test('la timba permite editar e imprimir H y F en notas y subdivisiones', { tag: '@mobile' }, async ({ page, isMobile }) => {
	const button = await openScore(page, [1], [1, 2, 3, [4, 5]], { type: 5, alias: 'Timba' })
	const note = page.locator('.note').nth(14)
	await note.click()
	await expect(note.locator('[data-contact=heel] svg')).toBeVisible()
	await note.click()
	await expect(note.locator('[data-contact=fingers] svg')).toBeVisible()
	await note.click()
	await expect(note.locator('.hit-content')).toBeEmpty()
	for (let i = 0; i < 3; i++) await note.click()
	await button('Digitación').click()
	await button('Pincel').click()
	await button('D · Derecha').click()
	await page.getByRole('button', { name: 'Talón de la mano · Sin asignar' }).click()
	await page.getByRole('button', { name: 'Puntas de los dedos · Sin asignar' }).click()
	await expect(page.locator('.multi-note b')).toHaveText(['D', 'D'])
	const symbols = page.locator('.multi-note .manoteo-symbol')
	await expect(symbols.first()).toHaveAttribute('data-contact', 'heel')
	await expect(symbols.last()).toHaveAttribute('data-contact', 'fingers')
	expect(await symbols.evaluateAll(items => items.every(item => {
		const box = item.parentElement!.getBoundingClientRect()
		const symbol = item.getBoundingClientRect()
		return symbol.left >= box.left && symbol.right <= box.right
	}))).toBe(true)
	await button('Golpes').click()
	await page.evaluate(() => { window.print = () => {} })
	await button(isMobile ? 'Más acciones' : 'Más opciones').click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	await expect(page.locator('.print-header')).toContainText('H▼ = Talón de la mano · F▲ = Puntas de los dedos')
	await expect(page.locator('.print-hit').filter({ hasText: /[BSOHF]/ })).toHaveText(['B', 'S', 'O', 'H▼ D', 'F▲ D'])
})

for (const view of ['horizontal', 'vertical']) {
	test(`seguimiento ${view} de silencios, subdivisiones, cambios de sección y vuelta al inicio`, { tag: '@mobile' }, async ({ page, isMobile }) => {
		if (isMobile) test.slow() // WebKit necesita más margen para recorrer los 97 pasos fotograma a fotograma.
		if (isMobile && view === 'horizontal') await page.setViewportSize({ width: 844, height: 390 })
		if (!isMobile) await page.setViewportSize({ width: 1280, height: 560 })
		const button = await openScore(page, [5, 1], [0, 0, [4, 5], 1], { type: 5, alias: 'Timba' })
		if (!isMobile && view === 'horizontal') {
			await button('Vista').click()
			await page.getByRole('switch', {name:'Vista horizontal'}).click()
			await page.keyboard.press('Escape')
			await expect(page.locator('.view-menu')).toBeHidden()
		}

		// Freeze only the clock read by the playhead. Step through the score without relying on timer precision.
		await page.evaluate(() => {
			const start = AudioBufferSourceNode.prototype.start
			AudioBufferSourceNode.prototype.start = function (...args) {
				if (this.buffer && this.buffer.duration > .001 && !document.body.dataset.downbeat) {
					const downbeat = Number(args[0]) - 14 / 6
					document.body.dataset.downbeat = String(downbeat)
					Object.defineProperty(this.context, 'currentTime', {
						get: () => downbeat + Number(document.body.dataset.offset || 0)
					})
				}
				return start.apply(this, args)
			}
		})
		await button('Reproducir canción').click()
		await expect(page.locator('body')).toHaveAttribute('data-downbeat', /.+/)
		const failures = await page.evaluate(async () => {
			const issues: string[] = []
			const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
			for (let step = 0; step <= 96; step++) {
				const index = step < 80 ? step : step % 16
				for (const sub of index % 16 === 14 ? [0, 1] : [null]) {
					document.body.dataset.offset = String((step + (sub === 1 ? .75 : .25)) / 6)
					await frame()
					await frame()
					await frame()
					const box = [...document.querySelectorAll('[data-playback-toolbar] button[aria-label="Parar reproducción"]')].map(el => el.getBoundingClientRect()).find(rect => rect.width)
					if (!box || !document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('[aria-label="Parar reproducción"]')) {
						issues.push(`Paso ${step}: botón de parada inaccesible`)
					}
					const notes = document.querySelectorAll('.instrument .note')
					const target = sub === null ? notes[index] : notes[index]?.querySelectorAll('.hit-content')[sub]
					if (notes.length !== (step >= 80 && step < 96 ? 16 : 80) ||
						!target?.classList.contains('!border-red-600') ||
						document.querySelectorAll('.instrument [class~="!border-red-600"]').length !== 1) {
						issues.push(`Paso ${step}, subdivisión ${sub}: resaltado incorrecto`)
						continue
					}
					const rect = target.getBoundingClientRect()
					const center = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
					if (!target.contains(center) || rect.left < -1 || rect.right > innerWidth + 1 || rect.top < -1 || rect.bottom > innerHeight + 1) {
						issues.push(`Paso ${step}: fuera de vista en ${Math.round(rect.x)},${Math.round(rect.y)}`)
					}
				}
			}
			return issues
		})
		await button('Parar reproducción').click()
		expect(failures).toEqual([])
		await expect(page.locator('.instrument [class~="!border-red-600"]')).toHaveCount(0)
	})
}

test('lectura protege los golpes y edición permite recuperar el compás quitado', { tag: '@mobile' }, async ({ page }) => {
	const button = await openScore(page, [2])
	const first = page.locator('.note').first()
	await button('Leer').click()
	await expect(button('Digitación')).toHaveCount(0)
	await first.click()
	await first.click({ button: 'right' })
	await expect(first.locator('.hit-content')).toHaveCount(1)
	await expect(first.locator('.hit-content > *')).toHaveCount(0)
	await button('Editar').click()
	await first.click()
	await expect(first.locator('.hit-content > *')).toHaveCount(1)
	await button('Quitar compás').click()
	await expect(page.locator('.note')).toHaveCount(16)
	await page.getByRole('region', { name: /Notifications/ }).getByRole('button', { name: 'Deshacer' }).click()
	await expect(page.locator('.note')).toHaveCount(32)
	await expect(first.locator('.hit-content > *')).toHaveCount(1)
	await button('Quitar compás').click()
	await expect(page.locator('.note')).toHaveCount(16)
})

test('la barra y el editor caben en teléfono y tableta verticales', { tag: '@mobile' }, async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 })
	const button = await openScore(page, [1])
	for (const width of [320, 390, 768]) {
		await page.setViewportSize({ width, height: 1024 })
		await expect(page.getByRole('button', { name: 'Reproducir canción' })).toHaveCount(1)
		await expect(button('Leer')).toBeInViewport()
		await expect.poll(() => button('Digitación').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
		for (const selector of ['[data-playback-toolbar] > div:visible', '.section', '.track-controls', '.score-line']) {
			const overflow = await page.locator(selector).first().evaluate(el => el.scrollWidth - el.clientWidth)
			expect(overflow, selector + ' a ' + width).toBeLessThanOrEqual(1)
		}
	}
})

test('busca partituras compartidas y permite recuperar la lista completa', { tag: '@mobile' }, async ({ page }) => {
	await page.route('**/api/public-pages/' + id, route => route.fulfill({
		json: { id, name: 'Ensayo', partitures: [{ id, name: 'Entrada' }, { id: '2', name: 'Cierre' }] }
	}))
	await page.goto('/public/' + id)
	const search = page.getByRole('searchbox', { name: 'Buscar partituras' })
	await search.fill('CIER')
	await expect(page.getByText('Cierre', { exact: true })).toBeVisible()
	await expect(page.getByText('Entrada', { exact: true })).toHaveCount(0)
	await search.fill('sin coincidencias')
	await expect(page.getByText('Sin resultados')).toBeVisible()
	await search.clear()
	await expect(page.getByText('Entrada', { exact: true })).toBeVisible()
})

test('permite escribir con el teclado y subdividir con S', async ({ page }) => {
	await openScore(page, [1])
	const cell = page.locator('.note').first()
	await cell.getByRole('button').press('Enter')
	await expect(cell.locator('.hit-content > *')).toHaveCount(1)
	await cell.getByRole('button').press('s')
	await expect(cell.getByRole('button')).toHaveCount(2)
})

test('cambiar de instrumento no escribe ni arrastra el golpe anterior', { tag: '@mobile' }, async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	const button = await openScore(page, [2])
	await button('Más acciones del instrumento').click()
	await page.getByRole('menuitem', { name: 'Duplicar' }).click()
	const tracks = page.locator('.score-line .instrument')
	await expect(tracks).toHaveCount(2)
	await button('Pincel').click()
	await button('X').click()
	const second = tracks.nth(1).locator('.note').first()
	await second.click()
	await expect(tracks.nth(1).locator('.voice-label').first()).toHaveClass(/marked/)
	await expect(button('X')).toHaveAttribute('aria-pressed', 'false')
	await second.click()
	await expect(second.locator('.hit-content')).toBeEmpty()
	await button('X').click()
	await second.click()
	await expect(second.locator('.hit-content > *')).toHaveCount(1)
	await button('Dividir').click()
	await second.click()
	await page.getByRole('dialog').getByRole('button', { name: '3' }).click()
	await expect(second.locator('.hit-content')).toHaveCount(3)
	await button('Deshacer').click()
	await expect(second.locator('.hit-content')).toHaveCount(1)
	await button('16 · Vista').click()
	await tracks.first().locator('.note').nth(15).click()
	await expect(button('16 · Vista')).toHaveAttribute('aria-pressed', 'true')
	await expect(page.locator('.pulse-lens')).toContainText('Pulso 4')
	await button('Pulso anterior').click()
	await expect(page.locator('.pulse-lens')).toContainText('Pulso 3')
	await button('Leer').click()
	await second.click()
	await expect(tracks.nth(1).locator('.voice-label.marked')).toHaveCount(2)
	await page.getByRole('combobox', {name:'Qué escuchar'}).click()
	await page.getByRole('option', {name:/^Sin /}).click()
	await page.getByRole('combobox', {name:'Qué mostrar'}).click()
	await page.getByRole('option').nth(2).click()
	await expect(page.getByRole('combobox', {name:'Qué escuchar'})).toContainText('Sin ')
	await expect(tracks.first().locator('.note').first()).toBeHidden()
	await page.getByRole('combobox', {name:'Qué mostrar'}).click()
	await page.getByRole('option', {name:'Ver todos'}).click()
	await expect(tracks.first().locator('.note').first()).toBeVisible()
	await page.setViewportSize({ width: 844, height: 390 })
	await expect(tracks.nth(1).locator('.voice-label')).toHaveCount(1)
	const label = tracks.nth(1).locator('.voice-label')
	const left = await label.evaluate(el => el.getBoundingClientRect().left)
	await page.locator('.ensemble').evaluate(el => { el.scrollLeft = 300 })
	await expect.poll(() => label.evaluate(el => el.getBoundingClientRect().left)).toBeCloseTo(left, 0)
})

test('al leer en escritorio la selección se quita con otro clic, fuera o con Escape', async ({ page }) => {
	const button = await openScore(page, [1])
	await button('Más acciones del instrumento').click()
	await page.getByRole('menuitem', { name: 'Duplicar' }).click()
	await button('Leer').click()
	const marked = page.locator('.voice-label.marked')
	const second = page.locator('.score-line .instrument').nth(1).locator('.voice-label').first()
	await expect(marked).toHaveCount(0)
	await second.click()
	await expect(marked).toHaveCount(1)
	await second.click()
	await expect(marked).toHaveCount(0)
	await second.click()
	await expect(marked).toHaveCount(1)
	await page.locator('.section').click({ position: { x: 3, y: 3 } })
	await expect(marked).toHaveCount(0)
	await second.click()
	await expect(marked).toHaveCount(1)
	await page.keyboard.press('Escape')
	await expect(marked).toHaveCount(0)
	const first = page.locator('.score-line .instrument').first().locator('.note').first()
	await page.getByRole('combobox', { name: 'Qué mostrar' }).click()
	await page.getByRole('option').nth(2).click()
	await expect(first).toBeHidden()
	await page.getByRole('combobox', { name: 'Qué mostrar' }).click()
	await expect(page.getByRole('listbox')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('listbox')).toHaveCount(0)
	await expect(first).toBeHidden()
	await page.keyboard.press('Escape')
	await expect(first).toBeVisible()
})

test('la mezcla restaura el volumen y mantiene el solo separado de la lectura', async ({ page }) => {
	const button = await openScore(page, [1])
	await button('Más acciones del instrumento').click()
	await page.getByRole('menuitem', { name: 'Duplicar' }).click()
	await page.getByLabel('Nombre del instrumento', {exact:true}).fill('Principal')
	const level = page.getByRole('slider', { name: 'Volumen de Alfaia', exact:true })
	await expect(level).toBeHidden()
	await button('Mezcla').click()
	await level.press('ArrowLeft')
	await expect(level).toHaveValue('0.99')
	await button('Silenciar Alfaia').click()
	await expect(level).toHaveValue('0')
	await button('Silenciar Alfaia').click()
	await expect(level).toHaveValue('0.99')
	await button('Solo Alfaia').click()
	await button('Leer').click()
	await expect(page.getByRole('combobox', {name:'Qué mostrar'})).toContainText('Ver todos')
	await expect(button('Solo Alfaia')).toHaveAttribute('aria-pressed', 'true')
	await button('Solo Alfaia').click()
	await page.getByRole('combobox', {name:'Qué mostrar'}).click()
	await page.getByRole('option').nth(2).click()
	await expect(button('Solo Alfaia')).toHaveAttribute('aria-pressed', 'false')
})

test('6/8 conserva los doce pasos al leer y permite editar seis por línea', { tag: '@mobile' }, async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	const song = [{
		id: 'intro', name: 'Intro', beat: { name: '6/8', beatsPerBar: 6, numOfGroups: 2 },
		instruments: [{
			id: 'caja', alias: 'Caixa', type: 0, lines: 1, vol: 1,
			noteLines: [[[1, 0, 0, 1, 0, 0], [1, 0, 0, 1, 0, 0]]]
		}]
	}]
	await page.route('**/api/partitures/' + id, route => route.fulfill({
		json: { id, version: 4, name: 'Ensayo', bpm: 90, song, visibility: 'public', can_manage: false }
	}))
	await page.goto('/canvas/' + id)
	await expect(page.locator('.note')).toHaveCount(12)
	await expect(page.locator('.voice-label')).toHaveCount(0)
	await expect(page.locator('.score-group[data-count]')).toHaveCount(2)
	await page.getByRole('button', { name: 'Leer', exact: true }).click()
	await expect(page.locator('.voice-title')).toHaveText('Caixa')
	const tops = await page.locator('.note').evaluateAll(notes => notes.map(note => note.getBoundingClientRect().top))
	expect(new Set(tops).size).toBe(1)
})

test('pinta un trazo, lo deshace entero y corrige una sola mano', async ({ page }) => {
	const button = await openScore(page, [1])
	const cells = page.locator('.note')
	await button('Pincel').click()
	await cells.first().hover()
	await page.mouse.down()
	await cells.nth(5).hover()
	await page.mouse.up()
	await expect(cells.locator('.hit-content > span')).toHaveCount(8)
	await button('Deshacer').click()
	await expect(cells.locator('.hit-content > span')).toHaveCount(2)
	await button('Digitación').click()
	await button('Pincel').click()
	await button('I · Izquierda').click()
	await cells.last().click()
	await expect(cells.locator('b')).toHaveText(['·', 'I'])
	await button('Deshacer').click()
	await expect(cells.locator('b')).toHaveText(['·', '·'])
})

test('la S modifica los canales en directo en sección y canción', async ({ page }) => {
	const button = await openScore(page, [1])
	await button('Más acciones del instrumento').click()
	await page.getByRole('menuitem', { name: 'Duplicar' }).click()
	await page.getByLabel('Nombre del instrumento', { exact: true }).fill('Caja principal')
	await button('Mezcla').click()
	await page.evaluate(() => {
		const original = AudioParam.prototype.setTargetAtTime
		AudioParam.prototype.setTargetAtTime = function (...args) {
			document.body.dataset.mix = (document.body.dataset.mix || '') + args[0]
			return original.apply(this, args)
		}
	})
	for (const play of ['Reproducir sección', 'Reproducir canción']) {
		await button(play).click()
		await expect(page.locator('.sounding')).not.toHaveCount(0)
		await page.evaluate(() => { document.body.dataset.mix = '' })
		await button('Solo Caja principal').click()
		await expect(page.locator('body')).toHaveAttribute('data-mix', /10|01/)
		await button('Solo Caja principal').click()
		await expect(page.locator('body')).toHaveAttribute('data-mix', /11$/)
		await button('Parar reproducción').click()
	}
})

test('el pincel táctil cruza grupos y deshace cada trazo de digitación', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'Usa eventos táctiles nativos de Chromium')
	await page.setViewportSize({ width: 390, height: 844 })
	const button = await openScore(page, [1])
	const session = await page.context().newCDPSession(page)
	await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
	const cells = page.locator('.note')
	async function swipe() {
		const first = (await cells.first().boundingBox())!
		const last = (await cells.nth(6).boundingBox())!
		const y = first.y + first.height / 2
		await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: first.x + first.width / 2, y }] })
		await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: last.x + last.width / 2, y }] })
		await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	}
	await button('Pincel').click()
	await swipe()
	await expect(cells.locator('.hit-content > span')).toHaveCount(9)
	await button('Digitación').click()
	await button('Pincel').click()
	await button('D · Derecha').click()
	await swipe()
	await expect(cells.locator('b')).toHaveText([...Array(7).fill('D'), '·', '·'])
	await button('Deshacer').click()
	await expect(cells.locator('b')).toHaveText(Array(9).fill('·'))
})

test('asigna manos por orden, salta silencios y permite corregir un golpe dividido', { tag: '@mobile' }, async ({page}) => {
	const button = await openScore(page, [1], [1, 0, [1, 0, 2], 2])
	await button('Digitación').click()
	const hands = page.locator('.note b')
	await button('Asignar izquierda').click()
	await button('Asignar derecha').click()
	await expect(hands).toHaveText(['I', 'D', '·', '·'])
	await hands.nth(1).click()
	await button('Asignar izquierda').click()
	await expect(page.locator('.selected-hit')).toHaveAttribute('data-hit', '0:3:2:2')
	await button('Asignar derecha').click()
	await button('Asignar izquierda').click()
	await expect(hands).toHaveText(['I', 'I', 'D', 'I'])
	await button('Deshacer').click()
	await expect(hands).toHaveText(['I', 'I', 'D', '·'])
})

test('sustituye y mueve un bloque conservando sus repeticiones', { tag: '@mobile' }, async ({page, isMobile}) => {
	await openScore(page, [1, 2])
	if (isMobile) await page.getByRole('button', {name: /Composición/}).click()
	const blocks = page.locator('[data-arrangement-id]')
	const first = blocks.first()
	const repeats = first.getByLabel('Repeticiones del bloque')
	await repeats.fill('3')
	await first.getByLabel('Corte del bloque 1').click()
	await page.getByRole('option', {name:'Parte 2'}).click()
	await expect(repeats).toHaveValue('3')
	await expect(first).toContainText('Parte 2')
	await first.getByLabel('Bajar bloque').click()
	await expect(blocks.nth(1).getByLabel('Repeticiones del bloque')).toHaveValue('3')
	await expect(repeats).toHaveValue('1')
})

test('edita y subdivide desde la lupa sin abandonar el compás entero', { tag: '@mobile' }, async ({page}) => {
	await page.setViewportSize({ width: 390, height: 844 })
	const button = await openScore(page, [2])
	await button('16 · Vista').click()
	await page.locator('.note').nth(12).click()
	await button('Editar posición 1, parte 1').click()
	await expect(page.locator('.note').nth(12).locator('.hit-content > span')).toHaveCount(1)
	await button('Dividir').click()
	await button('Dividir posición 1, parte 1').click()
	await page.getByRole('dialog').getByRole('button', { name: '3' }).click()
	await button('Editar posición 1, parte 3').click()
	await expect(page.locator('.note').nth(12).locator('.hit-content > span')).toHaveCount(2)
	await button('Pulso siguiente').click()
	await expect(page.locator('.pulse-lens')).toContainText('Compás 2 · Pulso 1')
	await expect(button('16 · Vista')).toHaveAttribute('aria-pressed', 'true')
	await button('Leer').click()
	await expect(page.getByLabel('Qué escuchar')).toHaveCount(0)
	await expect(button('Destacar')).toHaveCount(0)
	await expect(button('Solo')).toHaveCount(0)
	await expect(page.locator('.voice-title')).toHaveText('Alfaia')
})

test('la timba sin otras voces aprovecha el ancho y agrupa las subdivisiones en orden', { tag: '@mobile' }, async ({page}) => {
	await page.setViewportSize({width: 320, height: 720})
	const button = await openScore(page, [3], [1, [1, 2, 3], 0, [2, 3]], {type: 5, alias: 'Timba'})
	await expect(page.locator('.sound-keys')).toHaveCount(0)
	await button('Pincel').click()
	const keys = page.locator('.sound-keys')
	await expect(keys.locator('button')).toHaveText(['B', 'S', 'O', 'H', 'F', ''])
	await expect(keys.locator('button [aria-hidden=true]')).toHaveCount(6)
	expect(await keys.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
	await button('Leer').click()
	await expect(page.locator('.voice-title')).toHaveText('Timba')
	await expect(page.locator('.voice-label')).toHaveCount(0)
	await expect(page.locator('.listen-select')).toHaveCount(0)
	const positions = await page.locator('.multi-note').first().locator('.hit-content').evaluateAll(hits =>
		hits.map(el => el.getBoundingClientRect().left))
	expect(positions[0]).toBeLessThan(positions[1])
	expect(positions[1]).toBeLessThan(positions[2])
	expect(await page.locator('.ensemble').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})

test('la barra de timba queda al pie en horizontal y muestra todos los golpes', { tag: '@mobile' }, async ({page}) => {
	await page.setViewportSize({width:844, height:390})
	const button = await openScore(page, [3], [1, 2, 3, 4], {type:5, alias:'Timba'})
	const dock = page.locator('.writing-dock')
	await button('Pincel').click()
	for (const width of [844, 667]) {
		await page.setViewportSize({width, height:375})
		await expect.poll(() => dock.evaluate(el => Math.abs(innerHeight - el.getBoundingClientRect().bottom))).toBeLessThan(2)
		await expect(button('F')).toBeInViewport({ratio:0.99})
		await button('Digitación').click()
		await expect(button('Asignar derecha')).toBeInViewport()
		await button('Golpes').click()
	}
})

test('el balanceo de timba coincide en paleta, lupa y lectura', { tag: '@mobile' }, async ({page}) => {
	await page.setViewportSize({width:390, height:844})
	const button = await openScore(page, [1], [4, 5, 0, 0], {type:5, alias:'Timba'})
	await button('16 · Vista').click()
	await page.locator('.note').nth(12).click()
	await button('Pincel').click()
	const contacts = (root: string) => page.locator(root + ' [data-contact]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-contact')))
	expect(await contacts('.sound-keys')).toEqual(['heel', 'fingers'])
	expect(await contacts('.pulse-lens')).toEqual(['heel', 'fingers'])
	await button('Leer').click()
	expect(await contacts('.score-line')).toEqual(['heel', 'fingers'])
})

test('Vista reúne conteo y manos y mantiene la preferencia al leer', { tag: '@mobile' }, async ({page}) => {
	const button = await openScore(page, [1])
	await button('Digitación').click()
	await button('Asignar derecha').click()
	await button('Golpes').click()
	await button('Vista').click()
	await page.getByRole('switch', {name:'Mostrar conteo'}).click()
	await page.getByRole('switch', {name:'Mostrar digitación'}).click()
	await page.keyboard.press('Escape')
	await button('Leer').click()
	await expect(page.locator('.note.show-note')).toHaveCount(16)
	await expect(page.locator('.note b')).toHaveCount(0)
	await button('Editar').click()
	await button('Digitación').click()
	await expect(page.locator('.note b').first()).toHaveText('D')
})

test('leer y editar mantienen la posición horizontal y solo avanzan al salir del encuadre', {tag:'@mobile'}, async ({page}) => {
	await page.setViewportSize({width:844, height:390})
	const button = await openScore(page, [5])
	const area = page.locator('.ensemble')
	await area.evaluate(el => { el.scrollLeft = 430 })
	const note = page.locator('.note').nth(16)
	const start = (await note.boundingBox())!.x
	await button('Leer').click()
	// El borde del primer pulso mide 2 px al editar y 1 px al leer.
	expect(await area.evaluate(el => el.scrollLeft)).toBe(430)
	expect(Math.abs((await note.boundingBox())!.x - start)).toBeLessThanOrEqual(1)
	await area.evaluate(el => { el.scrollLeft = 0 })
	await button('Reproducir sección').click()
	await expect(page.locator('.sounding')).not.toHaveCount(0)
	await page.waitForFunction(() => Array.from(document.querySelectorAll('.note')).findIndex(el => el.classList.contains('sounding')) >= 7, null, {timeout:5000})
	expect(await area.evaluate(el => el.scrollLeft)).toBe(0)
	await expect.poll(() => area.evaluate(el => el.scrollLeft), {timeout:5000}).toBeGreaterThan(0)
	await button('Parar reproducción').click()
})

test('Vista permite ocultar y recuperar la navegación sin deformar los interruptores', {tag:'@mobile'}, async ({page}) => {
	await page.setViewportSize({width:390,height:844})
	const button = await openScore(page, [6])
	const nav = page.locator('[data-playback-nav]')
	const dock = page.locator('.writing-dock')
	const original = (await dock.boundingBox())!.y
	await button('Vista').click()
	const toggle = page.getByRole('switch', {name:'Mostrar navegación'})
	await expect(toggle).toBeChecked()
	const box = (await toggle.boundingBox())!
	expect(box.width).toBeGreaterThan(box.height)
	const thumb = toggle.locator('[data-slot="thumb"]')
	await expect.poll(async () => {
		const [frame, knob] = [(await toggle.boundingBox())!, (await thumb.boundingBox())!]
		return Math.round(frame.x + frame.width - knob.x - knob.width)
	}).toBe(2)
	await toggle.click()
	await expect(nav).toHaveCount(0)
	await page.keyboard.press('Escape')
	await expect.poll(async () => (await dock.boundingBox())!.y - original).toBeGreaterThan(50)
	await button('Vista').click()
	await toggle.click()
	await expect(nav).toBeVisible()
})

test('mantener pulsado explica Dividir en un diálogo sin activarlo ni desplazar la barra', async ({page, browserName}) => {
	test.skip(browserName !== 'chromium', 'Eventos táctiles nativos de Chromium')
	await page.setViewportSize({width:390,height:844})
	const button = await openScore(page,[2])
	const tool = button('Dividir')
	const keys = page.locator('.write-modes')
	const y = (await keys.boundingBox())!.y
	const session = await page.context().newCDPSession(page)
	await session.send('Emulation.setTouchEmulationEnabled', {enabled:true})
	const rect = (await tool.boundingBox())!
	await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:rect.x+10,y:rect.y+10}]})
	const dialog = page.getByRole('dialog', {name:'Dividir'})
	await expect(dialog).toContainText('Toca una casilla para dividirla')
	await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]})
	await page.waitForTimeout(300)
	await expect(dialog).toBeVisible()
	await dialog.getByRole('button', {name:'Entendido'}).click()
	await expect(dialog).toHaveCount(0)
	await expect(tool).toHaveAttribute('aria-pressed','false')
	await tool.click()
	await expect(tool).toHaveAttribute('aria-pressed','true')
	expect((await keys.boundingBox())!.y).toBe(y)
})

test('Flam se aplica una vez y se puede corregir sin abrir el pincel', {tag:'@mobile'}, async ({page}) => {
	await page.setViewportSize({width:390,height:844})
	const button = await openScore(page, [1])
	await button('Digitación').click()
	await button('Flam').click()
	await expect(button('Flam')).toHaveAttribute('aria-pressed','true')
	await button('iD · Asignar derecha con flam').click()
	await expect(button('Flam')).toHaveAttribute('aria-pressed','false')
	await button('Asignar izquierda').click()
	await expect(page.locator('.note b')).toHaveText(['iD','I'])
	await button('Golpe anterior').click()
	await button('Flam').click()
	await expect(page.locator('.note b')).toHaveText(['D','I'])
	await button('Golpes').click()
	await expect(button('Dividir')).toBeVisible()
})

test('Paso a paso y Pincel comparten las acciones de todo el instrumento', {tag:'@mobile'}, async ({page}) => {
	await page.setViewportSize({width:390,height:844})
	const button = await openScore(page, [1], [1, 1, 1, 1])
	await button('Digitación').click()
	await button('Asignar derecha').click()
	await button('Acciones para todo el instrumento').click()
	await page.getByRole('menuitem', {name:'Completar las que faltan alternando'}).click()
	await expect(page.locator('.note b')).toHaveText(['D','I','D','I'])
	await button('Acciones para todo el instrumento').click()
	await expect(page.getByRole('menuitem', {name:'Completar las que faltan alternando'})).toBeDisabled()
	await page.getByRole('menuitem', {name:'Intercambiar izquierda y derecha'}).click()
	await expect(page.locator('.note b')).toHaveText(['I','D','I','D'])
	await button('Pincel').click()
	await button('Acciones para todo el instrumento').click()
	await page.getByRole('menuitem', {name:'Generar D–I–D–I'}).click()
	await expect(page.locator('.note b')).toHaveText(['D','I','D','I'])
})

test('los modos de Golpes y Digitación explican qué hacen y la paleta solo aparece al pintar', async ({page}) => {
	await page.setViewportSize({width:390,height:844})
	const button = await openScore(page, [1])
	await expect(page.locator('.sound-keys')).toHaveCount(0)
	await button('Pincel').click()
	await expect(page.locator('.sound-keys')).toBeVisible()
	await button('Dividir').click()
	await expect(page.locator('.sound-keys')).toHaveCount(0)
	await button('Digitación').click()
	await button('Paso a paso').hover()
	await expect(page.getByText(/Salta solo al siguiente golpe/).first()).toBeVisible()
	await button('Pincel').hover()
	await expect(page.getByText(/toca o arrastra sobre los golpes/).first()).toBeVisible()
	await page.mouse.move(0, 0)
	expect(await page.locator('button').evaluateAll(buttons => buttons.filter(b => getComputedStyle(b).userSelect !== 'none').length)).toBe(0)
	const name = page.getByRole('textbox', {name:'Nombre del instrumento'}).filter({visible:true}).first()
	await name.fill('Surdo')
	await expect(name).toHaveValue('Surdo')
	await button('Ampliar pulso').click({force:true})
	await expect(page.getByRole('dialog', {name:'Ampliar pulso'})).toContainText('Está disponible en Golpes')
	await page.getByRole('button', {name:'Entendido'}).click()
	await expect(page.locator('.pulse-lens')).toHaveCount(0)
})

test('el audio interrumpido por iOS no bloquea la reproducción al volver', { tag: '@mobile' }, async ({ page }) => {
	const button = await openScore(page, [2])
	await page.evaluate(() => {
		const create = AudioContext.prototype.createBufferSource
		AudioContext.prototype.createBufferSource = function () {
			Object.assign(window, { playbackContext: this })
			return create.call(this)
		}
	})
	type Audio = Window & typeof globalThis & { playbackContext: AudioContext, interrupted?: AudioContext }
	// Simula iOS: el contexto queda 'interrupted' y resume() no se resuelve nunca.
	const interrupt = () => page.evaluate(() => {
		const audio = window as Audio
		const context = audio.playbackContext
		audio.interrupted = context
		Object.defineProperty(context, 'state', { configurable: true, get: () => 'interrupted' })
		context.resume = () => new Promise(() => {})
	})

	// Con la canción sonando, al volver a la página sin poder reanudar, el botón vuelve a «Reproducir».
	await button('Reproducir canción').click()
	await page.waitForFunction(() => 'playbackContext' in window)
	await expect(button('Parar reproducción')).toBeVisible()
	await interrupt()
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
	await expect(button('Reproducir canción')).toBeVisible({ timeout: 5000 })

	// La siguiente reproducción sustituye el contexto bloqueado por uno nuevo y suena.
	await button('Reproducir canción').click()
	await expect(button('Parar reproducción')).toBeVisible()
	await expect.poll(() => page.evaluate(() => {
		const audio = window as Audio
		return audio.playbackContext !== audio.interrupted && audio.playbackContext.state === 'running'
	}), { timeout: 5000 }).toBe(true)
	await button('Parar reproducción').click()
})

async function cutStart(page: Page) {
	await page.getByRole('button', { name: 'Compás 4/4', exact: true }).click()
	await page.getByRole('menuitem', { name: 'Empieza en el pulso 1' }).click()
	await page.getByRole('menuitemcheckbox', { name: 'Pulso 4' }).click()
	await expect(page.getByRole('button', { name: 'Compás 4/4, recortado' })).toBeVisible()
	await expect(page.locator('.score-group.cut-pulse')).toHaveCount(3)
	await expect(page.locator('[data-group="0-3"]')).not.toHaveClass(/cut-pulse/)
}

test('recorta el principio de una sección desde el menú del compás', { tag: '@mobile' }, async ({ page }) => {
	await openScore(page, [1])
	await cutStart(page)
})

test('el recorte se respeta al exportar e imprimir', async ({ page }) => {
	const button = await openScore(page, [1])
	await cutStart(page)
	await button('Más opciones').click()
	const downloading = page.waitForEvent('download')
	await page.getByText('Descargar MP3', { exact: true }).last().click()
	const bytes = await readFile(await (await downloading).path())
	const audio = await page.evaluate(async base64 => {
		const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
		const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data.buffer)
		const firstHit = buffer.getChannelData(0).findIndex(value => Math.abs(value) > .01)
		return { duration: buffer.duration, onset: firstHit / buffer.sampleRate }
	}, bytes.toString('base64'))
	// Solo suena el cuarto pulso: dura un pulso y el primer golpe cae en su tercera semicorchea.
	expect(Math.abs(audio.duration - 60 / 90)).toBeLessThan(.1)
	expect(Math.abs(audio.onset - 2 * 60 / 90 / 4)).toBeLessThan(.1)

	await page.evaluate(() => { window.print = () => {} })
	await button('Más opciones').click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	await expect(page.locator('.print-group.print-cut')).toHaveCount(3)
	await expect(page.locator('.print-group:not(.print-cut) .print-note')).toHaveCount(4)
})

test('al leer colorea las manos o los tipos de golpe con su leyenda', { tag: '@mobile' }, async ({ page }) => {
	const button = await openScore(page, [1])
	await button('Digitación').click()
	await button('Asignar derecha').click()
	await button('Golpes').click()
	await button('Leer').click()
	const right = page.locator('.hit-content[data-tone="D"]')
	await expect(right).toHaveCount(1)
	await expect(right).toHaveCSS('color', 'rgb(29, 78, 216)')
	await expect(page.getByRole('list', { name: 'Leyenda de colores' })).toContainText('Derecha')

	const colors = page.getByRole('group', { name: 'Colorear al leer' })
	await button('Vista').click()
	await colors.getByRole('button', { name: 'Golpes' }).click()
	await page.keyboard.press('Escape')
	await expect(page.locator('.hit-content[data-tone]')).toHaveCount(0)
	// El golpe principal (X) queda en negro y el grave (—) toma su color.
	const strokes = page.locator('[data-group="0-3"] .hit-content')
	await expect(strokes.nth(2)).not.toHaveAttribute('style', /color/)
	await expect(strokes.nth(3)).toHaveCSS('color', 'rgb(15, 118, 110)')
	await expect(page.getByRole('list', { name: 'Leyenda de colores' }).getByRole('listitem')).toHaveCount(2)

	await button('Vista').click()
	await colors.getByRole('button', { name: 'Nada' }).click()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('list', { name: 'Leyenda de colores' })).toHaveCount(0)
	await expect(strokes.nth(3)).not.toHaveAttribute('style', /color/)
	expect(await page.evaluate(() => localStorage.getItem('mestrejs:colorBy'))).toBe('none')

	// La paleta del pincel solo usa los colores de golpe cuando se colorea por golpes.
	await button('Editar').click()
	await button('Pincel').click()
	const palette = page.getByRole('group', { name: 'Golpes' }).filter({ visible: true })
	await expect(palette.getByRole('button', { name: '—' })).not.toHaveAttribute('style', /color/)
	await button('Vista').click()
	await colors.getByRole('button', { name: 'Golpes' }).click()
	await page.keyboard.press('Escape')
	await expect(palette.getByRole('button', { name: 'X' })).not.toHaveAttribute('style', /color/)
	await expect(palette.getByRole('button', { name: '—' })).toHaveCSS('color', 'rgb(15, 118, 110)')
})

test('Parar sigue al alcance durante la canción y el corte', { tag: '@mobile' }, async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 640 })
	const button = await openScore(page, [16])
	for (const play of ['Reproducir canción', 'Reproducir sección']) {
		await button(play).click()
		await expect(page.locator('.sounding')).not.toHaveCount(0)
		const stop = page.locator('[data-playback-toolbar]').getByRole('button', { name: 'Parar reproducción' })
		await page.evaluate(() => {
			window.scrollTo(0, document.body.scrollHeight)
			const tools = document.querySelector('.mobile-tools')!
			tools.scrollLeft = tools.scrollWidth
		})
		await expect(stop).toBeInViewport({ ratio: 1 })
		await expect(stop).toHaveText('Parar')
		const box = (await stop.boundingBox())!
		// A locator click would scroll an inaccessible button back into view.
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
		await expect(button('Reproducir canción')).toBeVisible()
		await expect(page.locator('.sounding')).toHaveCount(0)
	}
})

test('Escape detiene la reproducción desde la partitura', async ({ page }) => {
	const button = await openScore(page, [5])
	await button('Reproducir canción').click()
	await expect(page.locator('.sounding')).not.toHaveCount(0)
	await page.keyboard.press('Escape')
	await expect(button('Reproducir canción')).toBeVisible()
	await expect(page.locator('.sounding')).toHaveCount(0)
})

test('una sección mezcla compases de 4/4, 2/4 y 5/4 sin partir las filas', { tag: '@mobile' }, async ({ page }) => {
	const noteLines = [
		[[1, 0, 0, 0], [0, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0]],
		[[1, 0, 0, 0], [2, 0, 0, 0]],
		[[1, 0, 0, 0], [0, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0], [3, 0, 0, 0]]
	]
	const section = { id: 'm', name: 'Mixta', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 },
		instruments: [{ id: 't', type: 5, alias: 'Timbal', lines: 3, vol: 1, noteLines }] }
	await page.route('**/api/partitures/' + id, route => route.fulfill({
		json: { id, version: 5, name: 'Ensayo', bpm: 90, song: [section], sectionLibrary: [section],
			arrangement: [{ id: 'a', sectionId: 'm', repeats: 1 }], visibility: 'public', can_manage: false }
	}))
	await page.goto('/canvas/' + id)
	await expect(page.locator('.note')).toHaveCount(44)
	const group = (key: string) => page.locator(`[data-group="${key}"]`).filter({ visible: true }).first()
	await expect(group('1-0')).toHaveAttribute('data-meter', '2/4')
	await expect(group('2-0')).toHaveAttribute('data-meter', '5/4')
	await expect(group('0-0')).not.toHaveAttribute('data-meter')
	if (!test.info().project.name.includes('iphone')) {
		// The 5/4 bar stays on one line and the 2/4 bar keeps its pulses under the 4/4 ones.
		const top = async (key: string) => (await group(key).boundingBox())!.y
		expect(await top('2-4')).toBe(await top('2-0'))
		expect((await group('1-1').boundingBox())!.x).toBe((await group('0-1').boundingBox())!.x)
	}
	await page.screenshot({ path: test.info().outputPath('compases.png'), fullPage: true })

	// En el PDF cada compás va entero en su línea y lleva la cifra donde cambia.
	if (test.info().project.name === 'iphone') return
	await page.evaluate(() => { window.print = () => {} })
	await page.getByRole('button', { name: 'Más opciones', exact: true }).filter({ visible: true }).first().click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	const lines = page.locator('.print-line')
	await expect(lines).toHaveCount(3)
	await expect(lines.nth(0).locator('.print-group')).toHaveCount(4)
	await expect(lines.nth(1).locator('.print-group')).toHaveCount(2)
	await expect(lines.nth(2).locator('.print-group')).toHaveCount(5)
	await expect(page.locator('.print-group[data-meter]')).toHaveCount(2)
	await expect(lines.nth(1).locator('.print-group').first()).toHaveAttribute('data-meter', '2/4')
})

test('repite compases, ajusta las pasadas y los imprime con signos de repetición', { tag: '@mobile' }, async ({ page }) => {
	const bar = (hit: number) => [[hit, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
	const section = { id: 'r', name: 'Repeticiones', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 },
		instruments: [{ id: 't', type: 0, alias: 'Alfaia', lines: 4, vol: 1, noteLines: [bar(1), bar(2), bar(2), bar(1)] }] }
	await page.route('**/api/partitures/' + id, route => route.fulfill({
		json: { id, version: 5, name: 'Ensayo', bpm: 90, song: [section], sectionLibrary: [section],
			arrangement: [{ id: 'a', sectionId: 'r', repeats: 1 }], visibility: 'public', can_manage: false }
	}))
	await page.goto('/canvas/' + id)
	await expect(page.locator('.note')).toHaveCount(64)
	const visible = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()

	// Compactar junta los compases 2 y 3, que son iguales.
	await page.getByRole('button', { name: /^Compás 4\/4/ }).filter({ visible: true }).first().click()
	await page.getByRole('menuitem', { name: 'Compactar compases repetidos' }).click()
	await expect(page.getByText('4 → 3 compases escritos')).toBeVisible()
	await visible('Compactar').click()
	await expect(page.locator('.note')).toHaveCount(48)
	await expect(page.locator('.repeat-chip')).toHaveText('×2')

	// Elegir los compases 2–3 y ampliar la repetición, luego subir las pasadas.
	await visible('Compás 2').click()
	await visible('Compás 3').click()
	await visible('Repetir').click()
	await visible('Una vez más').click()
	await expect(page.locator('.repeat-apply')).toContainText('Los compases 2–3 sonarán 3 veces')
	await visible('Aplicar').click()
	await expect(page.locator('.repeat-chip')).toHaveText('×3')

	// Borrar y deshacer cuentan para todo el corte.
	await visible('Borrar').click()
	await expect(page.locator('.note')).toHaveCount(16)
	await visible('Deshacer').click()
	await expect(page.locator('.note')).toHaveCount(48)
	await expect(page.locator('.repeat-chip')).toHaveText('×3')

	// El número de pasadas abre los mismos controles.
	await page.locator('.repeat-chip').click()
	await expect(page.locator('.repeat-field output')).toHaveText('×3')
	await expect(page.locator('.bar-tools')).toBeInViewport({ ratio: 1 })
	await visible('Cerrar').click()

	// Los números de compás son una sola parada del tabulador; las flechas pasan de uno a otro.
	await expect(page.locator('button.bar-number[tabindex="0"]')).toHaveCount(1)
	await page.locator('button.bar-number').first().focus()
	await page.keyboard.press('ArrowDown')
	await expect(visible('Compás 2')).toBeFocused()

	if (test.info().project.name === 'iphone') return
	// En la vista horizontal cada número va debajo de su compás y también sirve para elegirlo.
	await visible('Vista').click()
	await page.getByRole('switch', { name: 'Vista horizontal' }).click()
	await page.keyboard.press('Escape')
	await expect(page.locator('.bar-foot')).toHaveCount(3)
	await visible('Compás 3').click()
	await expect(page.locator('.bar-tools strong')).toHaveText('Compás 3')
	await visible('Cerrar').click()
	await page.evaluate(() => { window.print = () => {} })
	await visible('Más opciones').click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	await expect(page.locator('.print-repeat-open')).toHaveCount(1)
	await expect(page.locator('.print-repeat-close')).toHaveAttribute('data-times', '3')
	await expect(page.locator('.print-line')).toHaveCount(3)
	// La barra va aparte: mezclar grosores en la caja hace que el PDF pierda sus bordes finos.
	await expect(page.locator('.print-sign')).toHaveCount(2)
	for (const box of ['.print-repeat-open', '.print-repeat-close']) {
		await expect(page.locator(box)).toHaveCSS('border-width', '1px')
		await expect(page.locator(box)).toHaveCSS('border-style', 'solid')
	}
})

test('la caixa repite un compás en todo el corte y al editar una copia cambian todas', { tag: '@mobile' }, async ({ page }) => {
	const bar = (hit: number) => [[hit, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
	const section = { id: 'g', name: 'Groove', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, instruments: [
		{ id: 't', type: 0, alias: 'Timba', lines: 4, vol: 1, noteLines: [bar(1), bar(2), bar(1), bar(2)] },
		{ id: 'c', type: 0, alias: 'Caixa', lines: 1, vol: 1, noteLines: [bar(1)] }
	] }
	await page.route('**/api/partitures/' + id, route => route.fulfill({
		json: { id, version: 5, name: 'Ensayo', bpm: 90, song: [section], sectionLibrary: [section],
			arrangement: [{ id: 'a', sectionId: 'g', repeats: 1 }], visibility: 'public', can_manage: false }
	}))
	await page.addInitScript(() => localStorage.setItem('mestrejs:showCopies', 'true'))
	await page.goto('/canvas/' + id)
	await expect(page.locator('.note')).toHaveCount(80)
	const visible = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
	await visible('Compás 1').click()
	await visible('Repetir').click()
	await page.locator('.repeat-field').getByRole('button', { name: 'Caixa' }).click()
	await expect(page.locator('.repeat-apply')).toContainText('Caixa tocará lo mismo hasta el compás 4')
	await visible('Aplicar').click()
	await expect(page.locator('.note')).toHaveCount(128)
	await expect(page.locator('.link-badge')).toHaveText(Array(3).fill('como el 1'))

	// Cambiar un golpe en la copia del compás 4 cambia el original y las demás copias.
	const caixaBar = (row: number) => page.locator(`[data-group="${row}-0"]`).nth(1).locator('.note')
	const third = (row: number) => caixaBar(row).nth(2).locator('.hit-content')
	await visible('Cerrar').click()
	await visible('Caixa').click()
	// Seleccionada, la copia conserva el rayado en todos sus pulsos, también en los alternos.
	for (const g of [0, 1, 2, 3]) {
		const pulse = page.locator(`[data-group="3-${g}"]`).nth(1)
		await expect(pulse).toHaveClass(/marked/)
		await expect(pulse).toHaveCSS('background-image', /repeating-linear-gradient/)
	}
	await caixaBar(3).nth(2).click()
	for (const row of [0, 1, 2, 3]) await expect(third(row)).not.toHaveAttribute('aria-label', /Silencio$/)
	await visible('Deshacer').click()
	for (const row of [0, 3]) await expect(third(row)).toHaveAttribute('aria-label', /Silencio$/)

	// Un compás nuevo entra en las dos voces y la caixa sigue con su ritmo.
	await visible('Añadir compás').click()
	await expect(page.locator('.note')).toHaveCount(160)
	await expect(page.locator('.link-badge')).toHaveCount(4)

	await page.locator('.link-badge').first().click()
	await visible('Hacer independiente').click()
	await expect(page.locator('.link-badge')).toHaveCount(3)
	await page.keyboard.press('Escape')

	// Tocar un tercer número empieza otra selección.
	await visible('Compás 1').click()
	await visible('Compás 3').click()
	await expect(page.locator('.bar-tools strong')).toHaveText('Compases 1–3')
	await visible('Compás 2').click()
	await expect(page.locator('.bar-tools strong')).toHaveText('Compás 2')
	await visible('Compás 1').click()
	await visible('Repetir').click()
	await page.locator('.repeat-field').getByRole('button', { name: 'Caixa' }).click()
	await visible('Hacer independiente').click()
	await expect(page.locator('.link-badge')).toHaveCount(0)
})

test('los compases repetidos de un instrumento se ocultan salvo que se pidan en Vista', { tag: '@mobile' }, async ({ page }) => {
	const bar = (hit: number) => [[hit, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
	const section = { id: 'g', name: 'Groove', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, instruments: [
		{ id: 'c', type: 1, alias: 'Caixa', lines: 4, vol: 1, noteLines: [bar(2), bar(2), bar(2), bar(2)], links: { 1: 0, 2: 0, 3: 0 } },
		{ id: 'r', type: 3, alias: 'Repique', lines: 4, vol: 1, noteLines: [bar(1), bar(2), bar(1), bar(1)], links: { 3: 0 } }
	] }
	await page.route('**/api/partitures/' + id, route => route.fulfill({
		json: { id, version: 5, name: 'Ensayo', bpm: 90, song: [section], sectionLibrary: [section],
			arrangement: [{ id: 'a', sectionId: 'g', repeats: 1 }], visibility: 'public', can_manage: false }
	}))
	await page.goto('/canvas/' + id)
	const visible = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
	const caixa = (row: number) => page.locator(`[data-group="${row}-0"]`).nth(0)
	const repique = (row: number) => page.locator(`[data-group="${row}-0"]`).nth(1)
	await expect(caixa(0)).toBeVisible()
	for (const row of [1, 2]) {
		await expect(caixa(row)).toBeHidden()
		// El conteo pasa a la primera voz escrita del compás.
		await expect(repique(row)).toHaveAttribute('data-count', '1')
	}
	// Un compás en el que todos repiten se sigue viendo entero.
	await expect(caixa(3)).toBeVisible()
	await expect(repique(3)).toBeVisible()
	const mark = visible('Caixa: igual hasta el final')
	await expect(mark).toBeVisible()
	// La marca cabe junto al nombre, sin pisar las casillas, también en un móvil estrecho.
	const size = page.viewportSize()!
	for (const width of test.info().project.name === 'iphone' ? [320, size.width] : [size.width]) {
		await page.setViewportSize({ ...size, width })
		await expect.poll(async () => {
			const [text, cells] = [await mark.boundingBox(), await caixa(0).boundingBox()]
			return !!text && !!cells && text.x + text.width <= cells.x + 1
		}).toBe(true)
	}

	// Mientras suena una copia oculta se ilumina su original.
	await visible('Reproducir sección').click()
	await expect(repique(1).locator('.sounding')).toHaveCount(1, { timeout: 10000 })
	await expect(page.locator('.instrument').first().locator('.sounding').filter({ visible: true })).toHaveCount(1)
	await visible('Parar sección').click()

	// Colorear por golpes también funciona con varios instrumentos.
	await visible('Vista').click()
	const colors = page.getByRole('group', { name: 'Colorear al leer' })
	await expect(page.getByText('Este corte no tiene manos escritas')).toBeVisible()
	await colors.getByRole('button', { name: 'Golpes' }).click()
	await expect(page.getByText('Los colores se ven en Leer.')).toBeVisible()
	await page.keyboard.press('Escape')
	await visible('Leer').click()
	for (const voice of [caixa(0), repique(1)]) await expect(voice.locator('.hit-content').first()).toHaveCSS('color', 'rgb(15, 118, 110)')
	await expect(page.getByRole('list', { name: 'Leyenda de colores' }).getByRole('listitem')).toHaveCount(2)
	await expect(page.locator('.color-legend li').first().locator('span').first()).toHaveCSS('color', 'rgb(15, 118, 110)')

	await visible('Vista').click()
	await page.getByRole('switch', { name: 'Mostrar compases repetidos' }).click()
	await page.keyboard.press('Escape')
	for (const row of [1, 2, 3]) await expect(caixa(row)).toBeVisible()
	await expect(mark).toHaveCount(0)

	// Lo elegido en Vista se conserva al volver a abrir la página.
	await page.reload()
	await expect(caixa(1)).toBeVisible()
	expect(await page.evaluate(() => [localStorage.getItem('mestrejs:showCopies'), localStorage.getItem('mestrejs:colorBy')])).toEqual(['true', 'hits'])

	if (test.info().project.name === 'iphone') return
	// El PDF sale como se ve: con los repetidos a la vista los imprime todos; sin ellos, una vez con sus signos.
	await page.evaluate(() => { window.print = () => {} })
	await visible('Más opciones').click()
	await page.getByText('Imprimir PDF', { exact: true }).last().click()
	const printed = page.locator('.print-instrument').first()
	await expect(printed.locator('.print-line')).toHaveCount(4)
	await expect(printed.locator('.print-repeat-close')).toHaveCount(0)
	await visible('Vista').click()
	await page.getByRole('switch', { name: 'Mostrar compases repetidos' }).click()
	await page.keyboard.press('Escape')
	await expect(printed.locator('.print-line')).toHaveCount(1)
	await expect(printed.locator('.print-repeat-close')).toHaveAttribute('data-times', '4')
	await expect(page.locator('.print-instrument').nth(1).locator('.print-line')).toHaveCount(4)
})

test('los selectores de la composición centran el nombre en altura, también si ocupa varias líneas', { tag: '@mobile' }, async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 780 })
	await page.goto('/canvas')
	const name = page.getByRole('textbox', { name: 'Nombre de la sección' })
	const selects = page.locator('aside [role="combobox"], aside button[aria-haspopup="listbox"]')
	for (const text of ['Intro', 'Convención de paz, himno de la escuela y llamada larga del maestro']) {
		await page.getByRole('button', { name: /^Editor/ }).click()
		await name.fill(text)
		await page.getByRole('button', { name: /^Composición/ }).click()
		await expect(selects).toHaveCount(2)
		for (const select of await selects.all()) {
			await expect(select).toContainText(text)
			const { off, left } = await select.evaluate(button => {
				const range = document.createRange()
				range.selectNodeContents(button.querySelector('[data-slot="value"]')!)
				const a = button.getBoundingClientRect(), b = range.getBoundingClientRect()
				return { off: Math.abs((a.top + a.bottom - b.top - b.bottom) / 2), left: b.left - a.left }
			})
			expect(off).toBeLessThanOrEqual(2)
			expect(left).toBeLessThan(16)
		}
	}
	if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
})

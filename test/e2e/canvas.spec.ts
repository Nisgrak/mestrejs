import { AxeBuilder } from '@axe-core/playwright'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const id = '00000000-0000-4000-8000-000000000001'

async function openScore(page: Page, rows: number[], lastGroup: (number | number[])[] = [0, 0, 1, 2]) {
	const song = rows.map((lines, index) => ({
		id: String(index + 1), name: `Parte ${index + 1}`,
		beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 },
		instruments: [{
			id: `alfaia-${index}`, type: 0, alias: 'Alfaia', lines, vol: 1,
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
	await button('Pausar reproducción').click()
	await expect(button('Reproducir canción')).toBeVisible()
})

test('alterna, invierte e imprime las manos y el mordente sin marcar silencios', async ({ page, browserName }) => {
	const button = await openScore(page, [1, 1])
	await button('Digitación').click()
	await expect(button('Mordente (flam)')).toBeDisabled()
	await button('Alternar D–I').click()
	await button('Invertir manos').click()
	await button('Mordente (flam)').click()
	await expect(button('I · Izquierda')).toHaveAttribute('aria-pressed', 'true')
	await button('Listo').click()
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
	await button('Digitación').focus()
	await page.keyboard.press('Enter')
	await button('D · Derecha').focus()
	await page.keyboard.press(nextControl)
	await expect(button('I · Izquierda')).toBeFocused()
	await page.keyboard.press('Space')
	await expect(button('I · Izquierda')).toHaveAttribute('aria-pressed', 'true')
	await page.keyboard.press(nextControl)
	await expect(button('Mordente (flam)')).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(button('Mordente (flam)')).toHaveAttribute('aria-pressed', 'true')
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
	await button('I · Izquierda').click()
	await button('Mordente (flam)').click()
	await page.locator('.note button').first().click()
	await button('Listo').click()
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
	for (const name of ['I · Izquierda', 'Mordente (flam)']) {
		await expect(reopened.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
	}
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
	await button('Pausar reproducción').click()
	await expect(button('Reproducir canción')).toBeVisible()
})

test('el PDF multipágina mantiene cada pareja de manos en su fila y dentro del papel', { tag: '@pdf' }, async ({ page }) => {
	const button = await openScore(page, [36])
	await button('Digitación').click()
	await button('Alternar D–I').click()
	await button('Listo').click()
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
	await button('Mordente (flam)').click()
	await touch(0)
	await expect(marks).toHaveText(['dI', 'D', 'I', 'D'])
	await button('Mordente (flam)').click()
	await button('D · Derecha').click()
	await touch(0)
	await expect(marks).toHaveText(['iD', 'D', 'I', 'D'])
	await button('Borrador').click()
	await touch(1)
	await touch(3)
	await expect(marks).toHaveText(['iD', '·', 'I', '·'])
	await button('Listo').click()
	await button('Digitación').click()
	await touch(0)
	await expect(marks).toHaveText(['iD', '·', 'I', '·'])
})

test('arrastra la mano activa sobre varios golpes con el ratón', async ({ page }) => {
	const button = await openScore(page, [1], [1, 2, 1, 2])
	await button('Digitación').click()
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

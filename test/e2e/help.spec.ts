import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// Wide screens show Aprender in the bar; the rest, everything under Menú.
const openLearn = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^(Aprender|Menú)$/ }).click()
const tour = (page: Page) => page.getByRole('region', { name: 'Recorrido guiado' })
const visible = (page: Page, selector: string) => page.locator(selector).filter({ visible: true }).first()
const blockSaves = async (page: Page) => {
	const saved: string[] = []
	await page.route('**/api/partitures**', route => {
		saved.push(route.request().method())
		return route.fulfill({ status: 500, json: {} })
	})
	return saved
}

test.describe('novedades', () => {
	test.use({ storageState: { cookies: [], origins: [] } })

	test('el aviso sale una sola vez, lleva a Contacto y se recupera desde el menú', { tag: '@mobile' }, async ({ page, browserName }) => {
		await page.goto('/canvas')
		const news = page.getByRole('dialog', { name: 'Novedades en MestreJS' })
		await expect(news).toBeVisible()
		await expect(news).toContainText('Digitación')
		// Some Firefox builds crash inside axe while it measures the contrast over the backdrop.
		if (browserName !== 'firefox') {
			const audit = await new AxeBuilder({ page }).include('[role=dialog]').analyze()
			expect(audit.violations.map(({ id }) => id)).toEqual([])
		}
		await news.getByRole('button', { name: 'Contacto' }).click()
		await expect(page.getByRole('heading', { name: 'Contacto' })).toBeVisible()
		await expect(page.getByLabel('Asunto')).toHaveValue('Comentarios sobre las novedades')

		await page.goto('/canvas')
		await expect(page.locator('.note')).toHaveCount(16)
		await expect(news).toHaveCount(0)
		await openLearn(page)
		await page.getByRole('menuitem', { name: 'Novedades' }).click()
		await expect(news).toBeVisible()
		await news.getByRole('button', { name: 'Probar: Digitación' }).click()
		await expect(tour(page).getByRole('heading')).toHaveText('Escribe las manos')
		await expect(news).toHaveCount(0)
	})
})

test('el recorrido se completa haciendo cada tarea y no guarda nada', { tag: '@mobile' }, async ({ page }) => {
	const saved = await blockSaves(page)
	await page.goto('/canvas?practica')
	const card = tour(page)
	await expect(card.getByRole('heading')).toHaveText('Aprende MestreJS tocando')
	await card.getByRole('button', { name: 'Empezar' }).click()
	const tasks: Record<number, () => Promise<void>> = {
		1: () => page.locator('.score-group.marked[data-group="0-3"] button').nth(1).click(),
		2: () => page.getByRole('button', { name: 'Reproducir sección' }).click(),
		4: () => page.getByRole('button', { name: 'Compás 1', exact: true }).click(),
		5: () => page.getByRole('button', { name: 'Digitación', exact: true }).click(),
		6: () => page.getByRole('button', { name: 'Asignar izquierda' }).click(),
		7: () => page.getByRole('button', { name: 'Leer', exact: true }).filter({ visible: true }).click()
	}
	for (let step = 1; step <= 9; step++) {
		await expect(card).toContainText(`Paso ${step} de 9`)
		await expect(page.locator('.tour-ring').first()).toBeVisible()
		if (tasks[step]) {
			await expect(card.locator('.tour-task')).not.toHaveClass(/done/)
			await tasks[step]()
			await expect(card.locator('.tour-task')).toHaveClass(/done/)
		}
		// Saving is explained, but the practice score is never sent.
		if (step === 9) {
			await visible(page, '[data-tour="save"]').click()
			await expect(page.getByText('Esta es la partitura de práctica', { exact: true })).toBeVisible()
		}
		const audit = await new AxeBuilder({ page }).include('.tour-card').analyze()
		expect(audit.violations.map(({ id }) => id)).toEqual([])
		await card.getByRole('button', { name: step === 9 ? 'Terminar' : 'Siguiente' }).click()
	}
	await card.getByRole('button', { name: 'Empezar mi partitura' }).click()
	await expect(card).toHaveCount(0)
	await expect(page).toHaveURL(/\/canvas$/)
	await expect(page.locator('.note')).toHaveCount(16)
	expect(saved).toEqual([])
})

test('el recorrido devuelve la partitura a medias tal como estaba', { tag: '@mobile' }, async ({ page }) => {
	await blockSaves(page)
	await page.goto('/canvas')
	const cell = page.locator('.note button').first()
	await cell.click()
	await expect(cell).toHaveAccessibleName(/X/)
	await openLearn(page)
	await page.getByRole('menuitem', { name: 'Recorrido guiado' }).click()
	await expect(tour(page)).toBeVisible()
	await expect(page.locator('.note')).toHaveCount(32)
	await page.keyboard.press('Escape')
	await expect(tour(page)).toHaveCount(0)
	await expect(page.locator('.note')).toHaveCount(16)
	await expect(cell).toHaveAccessibleName(/X/)
	await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('salir al recorrido justo después de escribir no pisa el borrador de una partitura compartida', { tag: '@mobile' }, async ({ page }) => {
	const id = '00000000-0000-4000-8000-000000000001'
	await page.route('**/api/partitures/' + id, route => route.fulfill({ json: {
		id, version: 4, name: 'Ensayo', bpm: 100, visibility: 'public', can_manage: false,
		song: [{ id: '1', name: 'Parte 1', beat: { name: '4/4', beatsPerBar: 4, numOfGroups: 4 }, instruments: [
			{ id: 'track', type: 0, alias: 'Alfaia', lines: 1, vol: 1, noteLines: [[[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]] }
		] }]
	} }))
	await page.goto('/canvas/' + id)
	const cell = page.locator('.note button').nth(1)
	await cell.click()
	await openLearn(page)
	await page.getByRole('menuitem', { name: 'Recorrido guiado' }).click()
	await expect(tour(page)).toBeVisible()
	// The autosave of the score left behind waits one second.
	await page.waitForTimeout(1500)
	await tour(page).getByRole('button', { name: 'Ahora no' }).click()
	await expect(page).toHaveURL(new RegExp(id))
	await expect(page.locator('.note')).toHaveCount(16)
	await expect(page.getByLabel('Nombre del instrumento')).toHaveValue('Alfaia')
	await expect(cell).toHaveAccessibleName(/X/)
	await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('la guía se recorre por temas, sirve para móvil y ordenador y permite probar la digitación', { tag: '@mobile' }, async ({ page, isMobile }) => {
	await page.goto('/guia')
	await expect(page).toHaveTitle('Guía de uso · MestreJS')
	const demo = page.locator('#digitacion .guide-demo')
	await expect(demo.locator('.note')).toHaveCount(16)
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
	const nav = page.getByRole('navigation', { name: 'Contenido de la guía' })
	if (isMobile) await nav.getByRole('button').click()
	await nav.getByRole('link', { name: 'Digitación' }).click()
	await expect(page.getByRole('heading', { name: /^Digitación/ })).toBeInViewport()
	await expect(nav.locator('[aria-current]')).toHaveText('Digitación')
	await demo.getByRole('button', { name: 'Asignar derecha' }).click()
	await expect(demo.getByRole('status')).toContainText('8/12')
	await demo.getByRole('button', { name: 'Reiniciar' }).click()
	await expect(demo.getByRole('status')).toContainText('7/12')

	await expect(page.locator('#teclado')).toBeVisible()
	const audit = await new AxeBuilder({ page }).include('.guide').exclude('.guide-demo-stage').analyze()
	expect(audit.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(n => n.target) }))).toEqual([])
	await page.getByRole('link', { name: 'Ir al editor' }).click()
	await expect(page).toHaveTitle('MestreJS')
})

test('la barra superior marca dónde estás, no cambia la partitura abierta y ordena la cuenta', { tag: '@mobile' }, async ({ page, isMobile }) => {
	await page.goto('/canvas')
	const bar = page.getByRole('banner')
	const cell = page.locator('.note button').first()
	await cell.click()
	await expect(cell).toHaveAccessibleName(/X/)
	if (isMobile) await bar.getByRole('button', { name: 'Menú' }).click()
	const editor = isMobile ? page.getByRole('menuitem', { name: 'Editor' }) : bar.getByRole('link', { name: 'Editor', exact: true })
	await editor.click()
	await expect(cell).toHaveAccessibleName(/X/)
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
	await expect(bar.getByRole('link', { name: 'Entrar' })).toBeVisible()
	if (isMobile) {
		await bar.getByRole('button', { name: 'Menú' }).click()
		await page.getByRole('menuitem', { name: 'Contacto' }).click()
	} else {
		await expect(editor).toHaveAttribute('aria-current', 'page')
		await bar.getByRole('link', { name: 'Contacto' }).click()
		await expect(bar.locator('[aria-current]')).toHaveText('Contacto')
	}
	await expect(page.getByRole('heading', { name: 'Contacto' })).toBeVisible()
	const audit = await new AxeBuilder({ page }).include('header').exclude('.topbar-logo').analyze()
	expect(audit.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(n => n.target) }))).toEqual([])
})

test('con la sesión iniciada la barra da acceso a las partituras y a cerrar sesión', { tag: '@mobile' }, async ({ page, isMobile }) => {
	await page.goto('/canvas')
	await expect(page.locator('.note')).toHaveCount(16)
	await page.evaluate(() => {
		const app = (document.querySelector('#__nuxt') as any).__vue_app__
		app.config.globalProperties.$pinia.state.value.song.user = { id: 'a', email: 'percusion@example.com' }
	})
	const bar = page.getByRole('banner')
	await expect(bar.getByRole('link', { name: 'Entrar' })).toHaveCount(0)
	await expect(bar.getByRole('link', { name: isMobile ? 'Partituras' : 'Mis partituras', exact: true })).toBeVisible()
	expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
	await bar.getByRole('button', { name: isMobile ? 'Menú' : 'Cuenta' }).click()
	if (isMobile) await expect(page.getByRole('menuitem', { name: 'Páginas de grupo' })).toBeVisible()
	await expect(page.getByRole('menu')).toContainText('percusion@example.com')
	await expect(page.getByRole('menuitem', { name: 'Cerrar sesión' })).toBeVisible()
})

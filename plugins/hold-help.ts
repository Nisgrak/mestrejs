import type { Directive } from 'vue'

export interface HoldHelp { title: string, text: string }

type HelpElement = HTMLElement & { _help?: HoldHelp, _timer?: ReturnType<typeof setTimeout> }

// En pantallas táctiles no hay hover: mantener pulsado abre la explicación en un diálogo
// y el toque que la abrió no activa el control.
export default defineNuxtPlugin(nuxtApp => {
	const current = useState<HoldHelp | undefined>('hold-help', () => undefined)
	let held: HTMLElement | undefined
	// El clic que sigue a una pulsación larga se anula en el documento, antes que cualquier manejador del control.
	if (import.meta.client) document.addEventListener('click', event => {
		if (!held || !held.contains(event.target as Node)) return
		held = undefined
		event.preventDefault()
		event.stopImmediatePropagation()
	}, true)
	const directive: Directive<HelpElement, HoldHelp> = {
		mounted(el, { value }) {
			el._help = value
			el.style.setProperty('user-select', 'none')
			el.style.setProperty('-webkit-user-select', 'none')
			el.style.setProperty('-webkit-touch-callout', 'none')
			const cancel = () => clearTimeout(el._timer)
			el.addEventListener('pointerdown', event => {
				held = undefined
				cancel()
				if (event.pointerType === 'mouse') return
				el._timer = setTimeout(() => {
					held = el
					if (el._help) current.value = el._help
				}, 500)
			})
			for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, cancel)
			el.addEventListener('contextmenu', event => event.preventDefault())
			// Sin esto, al levantar el dedo el navegador lanza un clic sobre el fondo del diálogo y lo cierra.
			el.addEventListener('touchend', event => { if (held === el) event.preventDefault() }, { passive: false })
		},
		updated(el, { value }) { el._help = value },
		beforeUnmount(el) { clearTimeout(el._timer) }
	}
	nuxtApp.vueApp.directive('help', directive)
})

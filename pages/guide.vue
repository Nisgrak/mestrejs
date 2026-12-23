<template>
	<div class="guide">
		<header class="guide-hero">
			<h1>Guía de MestreJS</h1>
			<p>Escribe ritmos de percusión, escúchalos y compártelos con tu grupo. Lo más rápido es aprender tocando: el recorrido usa una partitura de práctica y dura unos 2 minutos.</p>
			<div class="flex flex-wrap items-center gap-2">
				<UButton size="lg" icon="i-lucide-route" to="/canvas?practica">Empezar el recorrido</UButton>
				<UButton size="lg" color="neutral" variant="ghost" icon="i-lucide-pencil" :to="{ name: 'Canvas' }">Ir al editor</UButton>
			</div>
		</header>

		<div class="guide-body">
			<nav class="guide-nav" aria-label="Contenido de la guía">
				<button type="button" class="guide-nav-toggle" :aria-expanded="menuOpen" aria-controls="guide-index" @click="menuOpen = !menuOpen">
					<UIcon name="i-lucide-list" aria-hidden="true" />
					<span>{{ topics.find(topic => topic.id === current)?.title }}</span>
					<UIcon name="i-lucide-chevron-down" class="ml-auto transition-transform" :class="{ 'rotate-180': menuOpen }" aria-hidden="true" />
				</button>
				<ul id="guide-index" :class="{ open: menuOpen }">
					<li v-for="topic in topics" :key="topic.id"><a :href="'#' + topic.id" :aria-current="current === topic.id ? 'location' : undefined" @click="menuOpen = false">{{ topic.title }}</a></li>
				</ul>
			</nav>

			<div class="guide-content">
				<section id="empezar">
					<h2>Tu primer ritmo</h2>
					<ol>
						<li>Abre el <NuxtLink :to="{ name: 'Canvas' }">editor</NuxtLink>. Ya hay un corte vacío con una caixa.</li>
						<li>Toca las casillas donde haya golpe. Cada grupo de cuatro casillas es un pulso.</li>
						<li>Pulsa <GuideKey icon="i-lucide-play">reproducir</GuideKey> junto al nombre del corte para escucharlo.</li>
						<li>Añade más instrumentos con <GuideKey icon="i-lucide-plus" label="Añadir" />, al lado: alfaia, caixa, gonge, repique, surdo o timba.</li>
						<li>Pulsa <GuideKey icon="i-lucide-save">Guardar</GuideKey>. Se copia un enlace que puedes enviar a tu grupo.</li>
					</ol>
					<dl class="guide-words">
						<div><dt>Corte</dt><dd>Un trozo de la canción: la base, una llamada, el final…</dd></div>
						<div><dt>Composición</dt><dd>El orden en que suenan los cortes y cuántas veces.</dd></div>
						<div><dt>Digitación</dt><dd>La mano con que se toca cada golpe.</dd></div>
					</dl>
				</section>

				<section id="golpes">
					<h2>Escribir golpes</h2>
					<p>Hay tres formas de escribir y puedes cambiar de una a otra cuando quieras.</p>
					<ul>
						<li><GuideKey>Cíclico</GuideKey> Cada toque cambia el golpe de la casilla. Tras el último vuelve al silencio.</li>
						<li><GuideKey>Pincel</GuideKey> Elige un golpe y toca o arrastra para repetirlo. El borrador <GuideKey icon="i-lucide-eraser" label="Borrador" /> deja la casilla en silencio.</li>
						<li><GuideKey>Dividir</GuideKey> Toca una casilla para meter en ella dos, tres o cuatro golpes, o volver a uno.</li>
					</ul>
					<GuideDemo kind="golpes" label="Completa el compás y dale a reproducir." />
					<ul>
						<li><GuideKey icon="i-lucide-undo-2">Deshacer</GuideKey> recupera el último cambio.</li>
						<li><GuideKey icon="i-lucide-zoom-in">Ampliar pulso</GuideKey> muestra un pulso en grande, útil cuando una casilla tiene varios golpes.</li>
						<li>En el móvil, los números de arriba (<GuideKey>16</GuideKey> <GuideKey>8</GuideKey> <GuideKey>4</GuideKey>) eligen cuántas casillas caben por línea.</li>
						<li>Con varios instrumentos, toca el nombre del que quieras escribir. El que está activo se ve en naranja.</li>
					</ul>
					<p class="guide-tip">¿No sabes qué hace un botón? En el móvil, mantenlo pulsado. En el ordenador, pasa el ratón por encima.</p>
				</section>

				<section id="digitacion">
					<h2>Digitación: qué mano toca <span class="guide-new">Nuevo</span></h2>
					<p>Escribe primero los golpes y después entra en <GuideKey>Digitación</GuideKey>. Cada golpe lleva una <b class="hand-i">I</b> (izquierda) o una <b class="hand-d">D</b> (derecha), y los silencios se saltan.</p>
					<GuideDemo kind="digitacion" label="Faltan manos por asignar: pulsa I o D para completarlas." />
					<ul>
						<li><GuideKey>Paso a paso</GuideKey> Pulsa <b class="hand-i">I</b> o <b class="hand-d">D</b> y se pasa solo al siguiente golpe sin mano. Para corregir uno, tócalo antes.</li>
						<li><GuideKey>Pincel</GuideKey> Elige una mano y toca o arrastra sobre los golpes.</li>
						<li><GuideKey>Flam</GuideKey> Añade un golpe de adorno con la otra mano: iD si el principal es de derecha, dI si es de izquierda.</li>
						<li><GuideKey icon="i-lucide-wand-sparkles" label="Acciones para todo el instrumento" /> Rellena todo el instrumento alternando manos, completa las que faltan o intercambia izquierda y derecha.</li>
					</ul>
					<p class="guide-tip">En el ordenador, en Paso a paso también puedes usar las teclas <UKbd value="I" /> y <UKbd value="D" />.</p>
					<UButton variant="soft" icon="i-lucide-route" to="/canvas?practica=digitacion">Aprender con el recorrido</UButton>
				</section>

				<section id="compases">
					<h2>Compases y repeticiones <span class="guide-new">Nuevo</span></h2>
					<p>Los números de la izquierda son los compases. Toca uno para elegirlo, y otro después para elegir todos los que hay entre los dos.</p>
					<GuideDemo kind="compases" label="Toca el 1 y pulsa Repetir." />
					<ul>
						<li><GuideKey icon="i-lucide-repeat">Repetir</GuideKey> con <GuideKey>Todos</GuideKey>: el compás se escribe una vez y suena las que elijas.</li>
						<li><GuideKey icon="i-lucide-repeat">Repetir</GuideKey> con un instrumento: solo esa voz sigue igual mientras las demás cambian. Si corriges un golpe, se corrige en todas sus copias.</li>
						<li><GuideKey icon="i-lucide-copy">Duplicar</GuideKey> y <GuideKey icon="i-lucide-trash-2">Borrar</GuideKey> actúan en todos los instrumentos.</li>
						<li><GuideKey>4/4</GuideKey> en esa misma barra cambia los pulsos solo de los compases elegidos: 2/4, 5/4…</li>
						<li><GuideKey icon="i-lucide-plus" label="Añadir" /> y <GuideKey icon="i-lucide-minus" label="Quitar" /> junto al nombre del instrumento añaden o quitan el último compás.</li>
					</ul>
					<p>El <GuideKey>4/4</GuideKey> que está junto al nombre del corte abre las opciones de todo el corte: pasar a 6/8, empezar o terminar en otro pulso y compactar los compases repetidos.</p>
					<p class="guide-tip warn">Cambiar un corte entre 4/4 y 6/8 borra sus golpes. Te lo preguntamos antes y puedes deshacerlo.</p>
				</section>

				<section id="composicion">
					<h2>Montar la canción</h2>
					<ol>
						<li>Abre <GuideKey icon="i-lucide-library">Cortes</GuideKey> (en el móvil, en la barra de abajo; en el ordenador, en la columna izquierda) y pulsa <GuideKey icon="i-lucide-folder-plus">Nuevo</GuideKey> para cada parte de la canción.</li>
						<li>En <GuideKey icon="i-lucide-list-music">Composición</GuideKey>, elige un corte, las repeticiones y pulsa <GuideKey>Añadir bloque</GuideKey>.</li>
						<li>Ordena los bloques con las flechas o arrastrándolos.</li>
						<li>Pulsa <GuideKey icon="i-lucide-play">reproducir</GuideKey> en la barra de arriba para oír la canción entera.</li>
					</ol>
					<p class="guide-tip">Si un corte aparece varias veces, al cambiarlo cambia en todas. Para hacer una variación, duplícalo primero en Cortes.</p>
				</section>

				<section id="ensayar">
					<h2>Leer y ensayar</h2>
					<ul>
						<li><GuideKey icon="i-lucide-book-open">Leer</GuideKey> quita las herramientas y evita cambios por un toque accidental. <GuideKey icon="i-lucide-pencil">Editar</GuideKey> las devuelve.</li>
						<li><GuideKey icon="i-lucide-repeat" label="Repetir" /> en la barra de arriba hace que la reproducción vuelva a empezar al acabar.</li>
						<li>Con varios instrumentos, puedes elegir cuáles oyes. En el móvil, <GuideKey icon="i-lucide-volume-2" label="Qué escuchar" /> permite oír todo, solo el tuyo o todo menos el tuyo, para tocarlo tú encima. En el ordenador, <GuideKey icon="i-lucide-sliders-vertical">Mezcla</GuideKey> ajusta el volumen de cada uno, <GuideKey>M</GuideKey> lo silencia y <GuideKey>S</GuideKey> lo deja solo.</li>
						<li>El tempo se cambia en BPM: al lado del nombre de la partitura o, en el móvil, tocando ese nombre.</li>
						<li>Para seguir el ritmo en una sola línea, gira el teléfono. En el ordenador, activa <strong>Vista horizontal</strong> en Vista.</li>
					</ul>
					<h3>Qué se ve en la partitura</h3>
					<p>En <GuideKey icon="i-lucide-eye">Vista</GuideKey> eliges:</p>
					<ul>
						<li><strong>Conteo</strong>: 1 E Y A sobre las casillas.</li>
						<li><strong>Digitación</strong>: las manos, si están escritas.</li>
						<li><strong>Compases repetidos</strong>: verlos todos o solo la primera vez.</li>
						<li><strong>Colorear al leer</strong>: por <GuideKey>Manos</GuideKey> (<b class="hand-d">derecha</b>, <b class="hand-i">izquierda</b>) o por tipo de <GuideKey>Golpes</GuideKey>.</li>
					</ul>
				</section>

				<section id="guardar">
					<h2>Guardar y compartir</h2>
					<p><GuideKey icon="i-lucide-save">Guardar</GuideKey> se resalta cuando hay cambios. Al guardar se copia el enlace de la partitura.</p>
					<div class="guide-compare">
						<div><h3>Sin cuenta</h3><p>Puedes escribir y guardar. Cualquiera con el enlace puede abrir la partitura, y cada vez que guardas se crea una copia nueva con su propio enlace.</p></div>
						<div><h3>Con cuenta</h3><p>Tus partituras quedan en <strong>Mis partituras</strong> y se actualizan al guardar. Empiezan como privadas y tú decides quién las ve.</p></div>
					</div>
					<ul>
						<li><GuideKey icon="i-lucide-link">Compartir enlace</GuideKey> copia el enlace y <GuideKey icon="i-lucide-share-2">Compartir</GuideKey> hace la partitura privada, pública o con contraseña. En el móvil están en <GuideKey icon="i-lucide-ellipsis-vertical" label="Más acciones" />; en el ordenador, en la barra de arriba.</li>
						<li>Si cierras sin guardar o te quedas sin conexión, los cambios quedan en este dispositivo y te preguntamos si quieres recuperarlos al volver.</li>
					</ul>
					<h3>Una página para tu grupo</h3>
					<p>Con cuenta, en <strong>Páginas de grupo</strong> puedes reunir varias partituras bajo un solo enlace con contraseña. Así todo el grupo encuentra el repertorio en el mismo sitio.</p>
				</section>

				<section id="exportar">
					<h2>PDF y MP3</h2>
					<ul>
						<li><GuideKey icon="i-lucide-printer">Imprimir PDF</GuideKey> y <GuideKey icon="i-lucide-download">Descargar MP3</GuideKey> están en <GuideKey icon="i-lucide-ellipsis-vertical" label="Más acciones" /> en el móvil, y en <GuideKey icon="i-lucide-chevron-down">Más opciones</GuideKey> en el ordenador.</li>
						<li>Para obtener el PDF, elige «Guardar como PDF» en la ventana de impresión.</li>
						<li>Si la partitura está guardada, el PDF lleva un código QR para abrirla desde el móvil.</li>
						<li>El MP3 contiene la composición entera con sus repeticiones.</li>
					</ul>
				</section>

				<section id="teclado">
					<h2>Atajos de teclado (ordenador)</h2>
					<table class="guide-keys">
						<tbody>
							<tr><th scope="row"><UKbd value="Enter" /> o <UKbd value="Espacio" /></th><td>Cambia el golpe de la casilla enfocada</td></tr>
							<tr><th scope="row"><UKbd value="S" /></th><td>Divide la casilla enfocada. También con clic derecho</td></tr>
							<tr><th scope="row"><UKbd value="I" /> <UKbd value="D" /></th><td>Asigna la mano en Digitación, Paso a paso</td></tr>
							<tr><th scope="row"><UKbd value="↑" /> <UKbd value="↓" /></th><td>Pasa de un número de compás a otro</td></tr>
							<tr><th scope="row"><UKbd value="Esc" /></th><td>Para la reproducción</td></tr>
						</tbody>
					</table>
				</section>

				<section id="dudas">
					<h2>Si algo no va</h2>
					<details><summary>No suena nada en el iPhone</summary><p>Sube el volumen y prueba a quitar el modo silencio. Si vuelves de otra aplicación, pulsa reproducir otra vez.</p></details>
					<details><summary>Toco una casilla y no cambia</summary><p>Mira si estás en Leer: pulsa Editar. Si hay varios instrumentos, el primer toque elige el instrumento y el siguiente escribe. En el móvil, con todas las casillas en una línea, el toque amplía el pulso para editarlo.</p></details>
					<details><summary>He borrado algo sin querer</summary><p>Pulsa Deshacer, en las herramientas del instrumento. Guarda los últimos 50 cambios del corte mientras lo tienes abierto.</p></details>
					<details><summary>No veo un compás que había escrito</summary><p>Cuando un instrumento repite un compás suyo, solo se escribe la primera vez. Actívalos en Vista, Mostrar compases repetidos.</p></details>
					<details><summary>No veo los colores</summary><p>Solo aparecen en Leer. Para ver los de las manos, el corte tiene que tener digitación.</p></details>
					<div class="guide-contact">
						<div><h3>¿Falta algo o has encontrado un error?</h3><p>Escríbenos. Tus comentarios nos ayudan a decidir qué mejorar.</p></div>
						<UButton icon="i-lucide-message-circle" :to="{ name: 'Contact' }">Contacto</UButton>
					</div>
				</section>
			</div>
		</div>
		<HoldHelpDialog />
	</div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'Guide', path: '/guia' })
useSeoMeta({
	title: 'Guía de uso · MestreJS',
	description: 'Aprende a escribir ritmos, poner la digitación, repetir compases, ensayar y compartir partituras de percusión con MestreJS.'
})

const menuOpen = ref(false)
const topics = [
	{ id: 'empezar', title: 'Tu primer ritmo' },
	{ id: 'golpes', title: 'Escribir golpes' },
	{ id: 'digitacion', title: 'Digitación' },
	{ id: 'compases', title: 'Compases y repeticiones' },
	{ id: 'composicion', title: 'Montar la canción' },
	{ id: 'ensayar', title: 'Leer y ensayar' },
	{ id: 'guardar', title: 'Guardar y compartir' },
	{ id: 'exportar', title: 'PDF y MP3' },
	{ id: 'teclado', title: 'Atajos de teclado' },
	{ id: 'dudas', title: 'Si algo no va' }
]

// The topic being read is the last one whose title went past the top of the screen.
const current = ref('empezar')
function follow() {
	const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
	const passed = topics.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 140)
	current.value = (atEnd ? topics.at(-1) : passed.at(-1))?.id ?? 'empezar'
}
onMounted(() => {
	window.addEventListener('scroll', follow, { passive: true })
	follow()
})
onBeforeUnmount(() => window.removeEventListener('scroll', follow))
</script>

<style>
.guide { max-width:1080px; margin:0 auto; padding:32px 24px 80px; color:#27272a; font-size:16px; line-height:1.6 }
.guide-hero { max-width:680px; padding-bottom:28px }
.guide h1 { font-size:32px; font-weight:750; line-height:1.15; letter-spacing:-.02em }
.guide-hero p { margin:10px 0 18px; color:#3f3f46; font-size:17px; text-wrap:pretty }
.guide-body { display:grid; grid-template-columns:210px minmax(0,1fr); gap:48px; align-items:start; border-top:1px solid #e7e4e0; padding-top:24px }
.guide-nav { position:sticky; top:20px }
.guide-nav-toggle { display:none }
.guide-nav ul { display:grid; gap:2px }
.guide-nav a { display:block; padding:6px 12px; border-radius:7px; color:#52525b; font-size:15px; line-height:1.4 }
.guide-nav a:hover { background:#f6f4f2; color:#18181b }
.guide-nav a[aria-current] { background:var(--mestre-orange-light); color:var(--mestre-orange-dark); font-weight:650 }
.guide-content > section { padding:28px 0 12px; scroll-margin-top:8px }
.guide-content > section:first-child { padding-top:0 }
.guide-content > section + section { border-top:1px solid #eeebe7 }
.guide h2 { margin-bottom:10px; font-size:23px; font-weight:700; line-height:1.25; letter-spacing:-.01em; text-wrap:balance }
.guide h3 { margin:18px 0 4px; font-size:17px; font-weight:700 }
.guide-content > section > :is(p, ul, ol, dl) { max-width:68ch; margin-bottom:12px }
.guide-content > section > ul > li { position:relative; padding:4px 0 4px 18px }
.guide-content > section > ul > li::before { content:""; position:absolute; left:3px; top:15px; width:6px; height:6px; border-radius:50%; background:var(--ui-primary) }
.guide-content ol { counter-reset:step }
.guide-content ol > li { position:relative; padding:5px 0 5px 40px; counter-increment:step }
.guide-content ol > li::before { content:counter(step); position:absolute; left:0; top:5px; display:grid; place-items:center; width:26px; height:26px; border-radius:50%; background:var(--mestre-orange-light); color:var(--mestre-orange-dark); font-size:14px; font-weight:700 }
.guide-content li > a { color:var(--mestre-orange-dark); font-weight:600; text-decoration:underline; text-underline-offset:3px }
.guide-tip { padding:10px 14px; border-radius:9px; background:#f6f4f2; font-size:15px }
.guide-tip.warn { background:#fff7e6; color:#6b3d05 }
.guide-new { display:inline-block; margin-left:6px; padding:0 9px; border-radius:999px; background:var(--mestre-orange-light); color:var(--mestre-orange-dark); font-size:13px; font-weight:700; line-height:22px; letter-spacing:0; vertical-align:middle }
.guide .hand-d { color:var(--mestre-hand-d) }
.guide .hand-i { color:#be185d }
.guide-words { display:grid; gap:6px; margin-top:18px }
.guide-words > div { display:grid; grid-template-columns:132px 1fr }
.guide-words dt { font-weight:700 }
.guide-compare { display:grid; grid-template-columns:1fr 1fr; gap:12px 28px; max-width:68ch; margin-bottom:12px }
.guide-compare h3 { margin-top:4px }
.guide-keys { border-collapse:collapse }
.guide-keys :is(th, td) { padding:7px 20px 7px 0; text-align:left; font-weight:400; border-bottom:1px solid #eeebe7 }
.guide-keys th { white-space:nowrap }
.guide details { max-width:68ch; border-bottom:1px solid #eeebe7 }
.guide summary { padding:11px 0; font-weight:600; cursor:pointer }
.guide details p { padding:0 0 14px 18px }
.guide-contact { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px 24px; margin-top:28px; padding:18px 20px; border-radius:12px; background:var(--mestre-orange-light) }
.guide-contact h3 { margin-top:0 }
@media (max-width:860px) {
	.guide { padding:20px 16px 64px }
	.guide h1 { font-size:27px }
	.guide-hero { padding-bottom:18px }
	.guide-body { display:block; padding-top:0; border-top:0 }
	.guide-nav { top:0; z-index:20; margin:0 -16px 14px; background:white; border-block:1px solid #e7e4e0; padding-top:env(safe-area-inset-top) }
	.guide-nav-toggle { display:flex; align-items:center; gap:10px; width:100%; min-height:48px; padding:0 16px; font-weight:650; color:var(--mestre-orange-dark); cursor:pointer }
	.guide-nav ul { display:none; position:absolute; inset:100% 0 auto; max-height:70dvh; overflow-y:auto; padding:6px 8px 10px; background:white; border-bottom:1px solid #e7e4e0; box-shadow:0 14px 24px rgb(24 24 27 / .12) }
	.guide-nav ul.open { display:grid }
	.guide-nav a { padding:10px 12px; font-size:16px }
	.guide-content > section { scroll-margin-top:calc(52px + env(safe-area-inset-top)) }
	.guide-compare { grid-template-columns:1fr }
}
@media (prefers-reduced-motion:no-preference) { html:has(.guide) { scroll-behavior:smooth } }
</style>

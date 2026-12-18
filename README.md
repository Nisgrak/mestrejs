# Nuxt 3 Minimal Starter

Look at the [Nuxt 3 documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install the dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm run dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm run build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm run preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Pruebas de MestreJS

Con Node 24 y las dependencias instaladas con pnpm, ejecuta las pruebas de Vitest y la comprobación de tipos con estos comandos.

```bash
node test/fixtures/directus.mjs
pnpm exec vue-tsc --noEmit
```

El comando requiere Docker, arranca Directus en el puerto local 18055 con usuarios y datos temporales, ejecuta las pruebas y elimina el contenedor. Para probar una instancia configurada en el entorno se puede ejecutar `pnpm test:coverage` directamente. El informe de Vitest se guarda en `coverage/index.html`. Mide el código TypeScript de `utils`, `stores`, `composables` y `server/utils`. Las pruebas de navegador se ejecutan por separado.

Para probar el editor en Chromium, Firefox y WebKit, instala Poppler para disponer de `pdftotext` (`poppler-utils` en Debian o Ubuntu, `poppler` en Homebrew). Después instala los navegadores una vez y ejecuta Playwright.

```bash
pnpm exec playwright install --with-deps chromium firefox webkit
pnpm test:e2e
```

Playwright usa la compilación de producción en `127.0.0.1:3218` y simula la lectura y el guardado de partituras con datos sintéticos. Los tres motores comprueban los silencios iniciales, la digitación y los mordentes en la vista de impresión y el audio del MP3 descargado. Chromium también genera el archivo PDF. WebKit permite detectar problemas del motor de Safari, aunque la aplicación Safari requiere una comprobación aparte en un dispositivo Apple.

Si la compilación ya está actualizada, ejecuta `pnpm exec playwright test` o selecciona un motor con `pnpm exec playwright test --project=webkit`. Los proyectos disponibles son `chromium`, `firefox`, `webkit` e `iphone` (WebKit con perfil de iPhone 13). Para indicar un ejecutable compatible puedes definir `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`, `PLAYWRIGHT_FIREFOX_EXECUTABLE_PATH` o `PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH`.

En servidores Linux sin dispositivo de sonido, Firefox puede dejar el reloj de Web Audio suspendido. Si ocurre, inicia PulseAudio con una salida virtual antes de ejecutar Playwright, por ejemplo con `pulseaudio --start --load=module-null-sink --exit-idle-time=-1` en un entorno de pruebas con PulseAudio instalado.

### Comprobaciones automáticas

GitHub Actions ejecuta las pruebas en cada envío de cambios y solicitud de incorporación. Linux comprueba los tipos, la cobertura y los cuatro perfiles de Playwright. macOS repite los dos perfiles de WebKit. Los informes, el PDF de prueba y las trazas de los fallos se conservan siete días.

- El presupuesto inicial de arranque es de 2 segundos entre el clic y la programación del primer golpe en una partitura de 1.632 notas. Los 14 silencios iniciales se verifican aparte.
- Chromium comprueba la posición de las manos y los saltos de página sobre un PDF A4 de 36 filas.
- Los perfiles de escritorio prueban la reapertura de una copia, el teclado y las reglas de axe en el panel de digitación.
- Los cuatro perfiles prueban la suspensión y reanudación de Web Audio al cambiar de pestaña. Las llamadas y el bloqueo de pantalla requieren un teléfono real.

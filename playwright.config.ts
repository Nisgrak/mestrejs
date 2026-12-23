import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3218'

export default defineConfig({
	testDir: './test/e2e',
	reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL,
		serviceWorkers: 'block',
		// The notice of new features opens on the first visit; its own test clears this.
		storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: [{ name: 'mestrejs:news', value: '2026-12' }] }] },
		trace: 'retain-on-failure'
	},
	workers: 1,
	projects: [
		...(['chromium', 'firefox', 'webkit'] as const).map(browserName => ({
			name: browserName,
			grepInvert: browserName === 'chromium' ? undefined : /@pdf/,
			use: {
				browserName,
				launchOptions: { executablePath: process.env[`PLAYWRIGHT_${browserName.toUpperCase()}_EXECUTABLE_PATH`] }
			}
		})),
		{
			name: 'iphone',
			grep: /@mobile/,
			use: {
				...devices['iPhone 13'],
				browserName: 'webkit',
				launchOptions: { executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH }
			}
		}
	],
	webServer: {
		command: 'node .output/server/index.mjs',
		env: { HOST: '127.0.0.1', PORT: '3218', NUXT_PUBLIC_DIRECTUS_URL: baseURL },
		url: baseURL
	}
})

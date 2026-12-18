import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
	test: {
		passWithNoTests: true,
		coverage: {
			provider: 'v8',
			include: ['utils/**/*.ts', 'stores/**/*.ts', 'composables/**/*.ts', 'server/utils/**/*.ts'],
			reporter: ['text', 'html', 'json-summary']
		},
		projects: [
			{
				resolve: {
					alias: {
						'@': rootDir,
						'~': rootDir
					}
				},
				test: {
					name: 'unit',
					include: ['test/unit/**/*.test.ts'],
					environment: 'node',
					testTimeout: 30000
				}
			},
			await defineVitestProject({
				test: {
					name: 'nuxt',
					include: ['test/nuxt/**/*.test.ts'],
					environment: 'nuxt'
				}
			})
		]
	}
})

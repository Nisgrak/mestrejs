// Run the policy suite against a disposable Directus database. Never seed the configured production URL.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const url = 'http://127.0.0.1:18055'
const admin = randomUUID()
const container = execFileSync('docker', [
	'run', '--detach', '--rm', '-p', '127.0.0.1:18055:8055',
	'-e', 'ADMIN_TOKEN', '-e', 'SECRET', '-e', 'ADMIN_EMAIL=admin@example.org',
	'-e', 'ADMIN_PASSWORD', '-e', 'TELEMETRY=false', '-e', 'RATE_LIMITER_ENABLED=false',
	'directus/directus:11.14.1@sha256:ed77e528106e51433ecf513755b13c1be1697daa5c63a264345e778f5f141285'
], {
	encoding: 'utf8',
	env: { ...process.env, ADMIN_TOKEN: admin, SECRET: randomUUID(), ADMIN_PASSWORD: randomUUID() }
}).trim()

async function post(path, body) {
	const response = await fetch(url + path, {
		method: 'POST',
		headers: { Authorization: 'Bearer ' + admin, 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	})
	if (!response.ok) throw new Error(path + ' ' + response.status + ' ' + await response.text())
	return (await response.json()).data
}

async function collection(name, fields) {
	await post('/collections', {
		collection: name, schema: {},
		fields: Object.entries({ id: 'integer', ...fields }).map(([field, type]) => ({
			field, type,
			schema: field === 'id' ? { is_primary_key: true, has_auto_increment: true } : {},
			meta: {}
		}))
	})
}

try {
	for (let attempt = 0; attempt < 90; attempt++) {
		if (await fetch(url + '/server/ping').then(r => r.ok).catch(() => false)) break
		await delay(1000)
	}
	await collection('partiture', {
		name: 'string', bpm: 'integer', song: 'json', sectionLibrary: 'json', arrangement: 'json',
		version: 'integer', user_created: 'uuid', visibility: 'string', share_password: 'string'
	})
	await collection('page', { name: 'string', user_created: 'uuid', date_updated: 'timestamp' })
	await collection('page_partiture', { page_id: 'integer', partiture_id: 'integer' })
	await post('/fields/page', { field: 'partitures', type: 'alias', schema: null, meta: { special: ['o2m'] } })
	await post('/relations', {
		collection: 'page_partiture', field: 'page_id', related_collection: 'page',
		meta: { one_field: 'partitures' }, schema: {}
	})
	const score = await post('/items/partiture', { name: 'Privada', visibility: 'private', bpm: 90, song: [], version: 5 })
	const page = await post('/items/page', { name: 'Ensayo' })
	const link = await post('/items/page_partiture', { page_id: page.id, partiture_id: score.id })

	const user = randomUUID()
	const server = randomUUID()
	for (const [name, token] of [['user', user], ['server', server]]) {
		const policy = await post('/policies', { name })
		await post('/users', { email: name + '@example.org', token, policies: [{ policy: policy.id }] })
		for (const collection of ['partiture', 'page', 'page_partiture']) {
			if (name === 'user' && collection === 'page_partiture') continue
			await post('/permissions', {
				collection, policy: policy.id, action: 'read',
				fields: name === 'server' ? ['*'] : ['id', 'name'],
				permissions: name === 'server' ? {} : { user_created: { _eq: '$CURRENT_USER' } }
			})
		}
	}
	execFileSync('pnpm', ['test:coverage'], {
		stdio: 'inherit',
		env: {
			...process.env, DIRECTUS_BASE_URL: url, DIRECTUS_EXPECT_PUBLIC_LOCKDOWN: 'true',
			DIRECTUS_SAMPLE_PARTITURE_ID: String(score.id), DIRECTUS_SAMPLE_PAGE_ID: String(page.id),
			DIRECTUS_SAMPLE_PAGE_PARTITURE_ID: String(link.id), DIRECTUS_USER_TOKEN: user,
			NUXT_DIRECTUS_SERVER_TOKEN: server
		}
	})
} finally {
	execFileSync('docker', ['rm', '-f', container])
}

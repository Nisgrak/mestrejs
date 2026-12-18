import type { H3Event } from 'h3'
import { directusUserFetch, getCurrentUserId } from '../../utils/directus'

interface UpdateSettingsBody {
	settings?: Record<string, unknown>
}

interface DirectusUserSettingsResponse {
	data?: {
		app_settings?: Record<string, unknown> | null
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const handler = async (event: H3Event) => {
	const userId = await getCurrentUserId(event)
	if (!userId) {
		throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
	}

	const body = await readBody<UpdateSettingsBody>(event)
	if (!isPlainObject(body?.settings)) {
		throw createError({ statusCode: 400, statusMessage: 'Missing settings object' })
	}

	const current = await directusUserFetch<DirectusUserSettingsResponse>(event, '/users/me', {
		query: {
			fields: 'app_settings'
		}
	})

	const merged = { ...(current.data?.app_settings ?? {}), ...body.settings }

	await directusUserFetch(event, '/users/me', {
		method: 'PATCH',
		body: { app_settings: merged }
	})

	return { success: true, settings: merged }
}

export default defineEventHandler(handler)

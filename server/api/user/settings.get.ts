import type { H3Event } from 'h3'
import { directusUserFetch, getCurrentUserId } from '../../utils/directus'

interface DirectusUserSettingsResponse {
	data?: {
		app_settings?: Record<string, unknown> | null
	}
}

const handler = async (event: H3Event) => {
	const userId = await getCurrentUserId(event)
	if (!userId) {
		throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
	}

	const response = await directusUserFetch<DirectusUserSettingsResponse>(event, '/users/me', {
		query: {
			fields: 'app_settings'
		}
	})

	return { settings: response.data?.app_settings ?? {} }
}

export default defineEventHandler(handler)

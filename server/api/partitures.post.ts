import { directusAdminFetch, getCurrentUserId } from '../utils/directus'
import type { H3Event } from 'h3'

interface CreatePartitureBody {
	name?: string
	bpm?: number
	song?: unknown
	sectionLibrary?: unknown
	arrangement?: unknown
	version?: number
}

interface DirectusCreateResponse {
	data?: {
		id?: string
	}
}

/**
 * Creación de partituras vía token de servidor.
 *
 * El cliente enruta aquí SOLO la creación anónima: un anónimo no tiene permiso de
 * lectura sobre `partiture` (para no poder enumerar el catálogo), y el SDK de Directus
 * necesita leer de vuelta el item recién creado, así que la creación directa desde el
 * navegador fallaba. Con el token de servidor evitamos esa dependencia.
 *
 * `user_created` es un campo auto-gestionado por Directus: al crear con el token de
 * servidor queda fijado al usuario de ese token, así que lo reajustamos después con un
 * PATCH al valor real (id del usuario logueado, o `null` para anónimo) para preservar el
 * modelo actual (las anónimas quedan sin dueño → públicas).
 */
const handler = async (event: H3Event): Promise<{ id: string }> => {
	const userId = await getCurrentUserId(event)
	const body = await readBody<CreatePartitureBody>(event)

	const name = typeof body?.name === 'string' ? body.name : ''
	const bpm = typeof body?.bpm === 'number' ? body.bpm : null

	if (!name) {
		throw createError({ statusCode: 400, statusMessage: 'Name is required' })
	}

	if (bpm === null) {
		throw createError({ statusCode: 400, statusMessage: 'Bpm is required' })
	}

	if (body?.song === undefined || body?.song === null) {
		throw createError({ statusCode: 400, statusMessage: 'Song is required' })
	}

	const createResponse = await directusAdminFetch<DirectusCreateResponse>('/items/partiture', {
		method: 'POST',
		query: {
			fields: 'id'
		},
		body: {
			name,
			bpm,
			song: body.song,
			sectionLibrary: body.sectionLibrary ?? null,
			arrangement: body.arrangement ?? null,
			version: typeof body?.version === 'number' ? body.version : null,
			visibility: userId ? 'private' : 'public'
		}
	})

	const id = createResponse.data?.id
	if (!id) {
		throw createError({ statusCode: 502, statusMessage: 'Directus did not return the created partiture id' })
	}

	// El token de servidor deja user_created = su propio usuario; lo ajustamos al valor real.
	await directusAdminFetch(`/items/partiture/${id}`, {
		method: 'PATCH',
		query: {
			fields: 'id'
		},
		body: {
			user_created: userId ?? null
		}
	})

	return { id }
}

export default defineEventHandler(handler)

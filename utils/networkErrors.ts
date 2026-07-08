function extractHttpStatus(error: unknown): number | null {
	let current: any = error

	for (let depth = 0; current && depth < 5; depth++) {
		const status = current.statusCode ?? current.status ?? current.response?.status
		if (typeof status === 'number') {
			return status
		}

		current = current.cause
	}

	return null
}

export function isNetworkError(error: unknown): boolean {
	if (extractHttpStatus(error) !== null) {
		return false
	}

	if (typeof navigator !== 'undefined' && navigator.onLine === false) {
		return true
	}

	let current: any = error
	for (let depth = 0; current && depth < 5; depth++) {
		if (current instanceof TypeError) {
			return true
		}

		const message = String(current.message || '')
		if (/failed to fetch|fetch failed|load failed|networkerror|network request failed/i.test(message)) {
			return true
		}

		current = current.cause
	}

	return false
}

export function isForbiddenError(error: unknown): boolean {
	const code = (error as any)?.cause?.data?.errors?.[0]?.extensions?.code
	const status = (error as any)?.statusCode || (error as any)?.cause?.statusCode
	const message = String((error as any)?.message || '')

	return code === 'FORBIDDEN' || status === 403 || message.includes('FORBIDDEN')
}

export function isAuthError(error: unknown): boolean {
	return extractHttpStatus(error) === 401
}

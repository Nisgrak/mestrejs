import { describe, expect, it } from 'vitest'
import { isAuthError, isForbiddenError, isNetworkError } from '../../utils/networkErrors'

function fetchErrorWithStatus(statusCode: number, message = `[POST] "x": ${statusCode}`) {
	const error = new Error(message) as Error & { statusCode: number, status: number }
	error.statusCode = statusCode
	error.status = statusCode
	return error
}

describe('isNetworkError', () => {
	it('detects a browser TypeError (Failed to fetch)', () => {
		expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true)
	})

	it('detects a Safari "Load failed" TypeError', () => {
		expect(isNetworkError(new TypeError('Load failed'))).toBe(true)
	})

	it('detects an ofetch FetchError without status wrapping a TypeError', () => {
		const error = new Error('fetch failed') as Error & { cause: unknown }
		error.cause = new TypeError('Failed to fetch')
		expect(isNetworkError(error)).toBe(true)
	})

	it('rejects errors carrying an HTTP status at any level', () => {
		expect(isNetworkError(fetchErrorWithStatus(500))).toBe(false)
		expect(isNetworkError(fetchErrorWithStatus(403))).toBe(false)

		const wrapped = new Error('request failed') as Error & { cause: unknown }
		wrapped.cause = { response: { status: 502 } }
		expect(isNetworkError(wrapped)).toBe(false)
	})

	it('rejects unrelated errors', () => {
		expect(isNetworkError(new Error('something else'))).toBe(false)
		expect(isNetworkError(undefined)).toBe(false)
		expect(isNetworkError(null)).toBe(false)
	})
})

describe('isForbiddenError', () => {
	it('detects the Directus FORBIDDEN extension code', () => {
		const error = new Error('request failed') as Error & { cause: unknown }
		error.cause = { data: { errors: [{ extensions: { code: 'FORBIDDEN' } }] } }
		expect(isForbiddenError(error)).toBe(true)
	})

	it('detects a 403 status code', () => {
		expect(isForbiddenError(fetchErrorWithStatus(403))).toBe(true)
	})

	it('detects FORBIDDEN in the message', () => {
		expect(isForbiddenError(new Error('FORBIDDEN: no access'))).toBe(true)
	})

	it('rejects network errors and other statuses', () => {
		expect(isForbiddenError(new TypeError('Failed to fetch'))).toBe(false)
		expect(isForbiddenError(fetchErrorWithStatus(500))).toBe(false)
	})
})

describe('isAuthError', () => {
	it('detects a 401 at any level', () => {
		expect(isAuthError(fetchErrorWithStatus(401))).toBe(true)

		const wrapped = new Error('request failed') as Error & { cause: unknown }
		wrapped.cause = { response: { status: 401 } }
		expect(isAuthError(wrapped)).toBe(true)
	})

	it('rejects other errors', () => {
		expect(isAuthError(fetchErrorWithStatus(403))).toBe(false)
		expect(isAuthError(new TypeError('Failed to fetch'))).toBe(false)
	})
})

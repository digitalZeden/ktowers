/**
 * The one place that talks to the API.
 *
 * Every call goes through `request`, so the token, the error shape and the
 * sign-out-on-401 rule are handled once instead of in forty components. A
 * component that builds its own fetch is a component that forgets one of them.
 *
 * Paths are always relative. The SPA is served from the same origin as the API
 * in production and Vite proxies /api in development, so there is no base URL
 * to configure, no CORS, and no cross-origin credentials to get wrong.
 */

const TOKEN_KEY = 'leasing.token'

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token)
  else sessionStorage.removeItem(TOKEN_KEY)
}

/** Raised for any non-2xx. Carries the status so callers can branch on 403. */
export class ApiError extends Error {
  constructor(status, message, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

let onUnauthorized = () => {}

/** The shell registers what to do when the token stops working. */
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn
}

// Accept the serving origin on HTTPS or trusted loopback. Only API paths may carry a token.
function localApiUrl(path) {
  const origin = window.location.origin
  const blocked = () => new ApiError(400, 'Leasing requests must stay on this site, over a secure connection.')
  if (typeof path !== 'string' || !path.startsWith('/api/v1/')) throw blocked()
  let url
  try {
    url = new URL(path, origin)
  } catch {
    throw blocked()
  }
  if (!window.isSecureContext || url.origin !== origin ||
      !url.pathname.startsWith('/api/v1/') || url.username || url.password) {
    throw blocked()
  }
  return url
}

export async function request(path, { method = 'GET', body, signal, csv = false, key } = {}) {
  const url = localApiUrl(path)
  const token = getToken()
  const headers = {}
  const binary = typeof Blob !== 'undefined' && body instanceof Blob
  if (body !== undefined && !binary) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  // The same key on a repeated request: the server books it once.
  if (key) headers['Idempotency-Key'] = key

  let response
  try {
    response = await fetch(url, {
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      method,
      headers,
      body: binary || body === undefined ? body : JSON.stringify(body),
      signal,
    })
  } catch (cause) {
    if (cause.name === 'AbortError') throw cause
    // A dead network and a 500 are different problems and read differently to
    // whoever is on the desk, so they get different messages.
    throw new ApiError(0, 'Cannot reach the local leasing service. Check that it is running.')
  }

  if (response.status === 401 && token && token === getToken()) {
    // The login call itself must be exempt: a wrong password would otherwise
    // sign the user out of a session they never had, and on the change-password
    // screen it would throw them back to login mid-change.
    if (!['/api/v1/auth/login', '/api/v1/auth/change-password'].includes(url.pathname)) {
      setToken(null)
      onUnauthorized()
    }
  }

  if (response.status === 204) return null
  if (csv && response.ok) return response.blob()

  let payload = null
  const type = response.headers.get('content-type') || ''
  if (type.includes('application/json')) {
    payload = await response.json().catch(() => null)
  }

  if (!response.ok) {
    const detail = payload?.detail
    const problems = payload?.problems || detail?.problems || (Array.isArray(detail) ? detail : [])
    const messages = problems.map((p) => typeof p === 'string' ? p :
      `${p.field || p.loc?.slice(1).join('.') || 'Field'} — ${p.problem || p.msg}`)
    const fallback = typeof detail === 'string' ? detail : detail?.detail || detail?.message
    throw new ApiError(response.status,
      messages.join('. ') || fallback || `Request failed (${response.status})`, detail)
  }
  return payload
}

export const api = {
  get: (path, opts) => request(path, opts),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
}

/** Money with two decimals. Never used for arithmetic — only for display. */
export function sar(value) {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (Number.isNaN(n)) return String(value)
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const RIYADH_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' })

/** The date alone. A timestamp arrives in UTC, so cutting its first ten
 *  characters showed yesterday for anything done before 3 a.m. in Riyadh. */
export function day(value) {
  if (!value) return '—'
  const text = String(value)
  return text.includes('T') ? RIYADH_DAY.format(new Date(text)) : text.slice(0, 10)
}

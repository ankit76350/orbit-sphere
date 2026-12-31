// The platform area's HTTP client. Every call goes to /api/..., which the dev server forwards to
// the backend. Cookies travel with the request because the page and the API share an origin.
//
// Staying signed in (identity #7): the idtoken cookie lasts 15 minutes, the refreshtoken 30 days.
// When a call fails because the idtoken is gone or stale, the client posts /auth/refresh once and
// retries the call. Two tabs refreshing at once is normal: the loser's refresh is refused, but the
// browser already holds the winner's new cookies, so the retry still goes ahead.

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  })

  if (res.status === 204) return null

  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = { message: text } }

  if (!res.ok) {
    const err = new Error(data?.message || `${res.status} ${res.statusText}`)
    err.status = res.status
    err.code = data?.code
    // { fieldName: ["message", ...] } on a 400 VALIDATION_FAILED, so a form can mark each box.
    err.fieldErrors = data?.fieldErrors || null
    throw err
  }
  return data
}

// Calls that never need a refresh first: they make or end the sign-in themselves, and a 401 from
// them means a wrong password or no session, not a stale idtoken.
const NO_REFRESH = new Set([
  '/auth/refresh', '/auth/sign-out', '/auth/sign-in', '/auth/sign-up', '/auth/verify-email',
  '/auth/resend-code', '/auth/forgot-password', '/auth/reset-password', '/auth/accept-invite',
  '/platform/auth/sign-in',
])

/** A refusal that a fresh idtoken would fix: none at all (the cookie ran out), or one too old. */
function staleSignIn(err, path) {
  if (NO_REFRESH.has(path)) return false
  if (err.status === 401) return true
  return err.status === 400 && (err.code === 'ID_TOKEN_EXPIRED' || err.code === 'TENANT_NOT_RESOLVED')
}

let refreshing = null
let refreshedAt = Date.now()

/**
 * POST /auth/refresh: new cookies, and the 30 days start again. Resolves to the answer, or null when
 * refused. Calls that overlap share one request, so ten failing calls do not mean ten refreshes.
 */
export function refreshSession() {
  if (!refreshing) {
    refreshing = request('POST', '/auth/refresh')
      .then((answer) => { refreshedAt = Date.now(); return answer })
      .catch(() => null)
      .finally(() => { refreshing = null })
  }
  return refreshing
}

/** When the cookies were last renewed, so a tab coming back from the background knows whether to. */
export function lastRefreshedAt() {
  return refreshedAt
}

async function call(method, path, body) {
  try {
    return await request(method, path, body)
  } catch (err) {
    if (!staleSignIn(err, path)) throw err
    await refreshSession()
    return request(method, path, body)
  }
}

export const api = {
  get: (path) => call('GET', path),
  post: (path, body) => call('POST', path, body),
  patch: (path, body) => call('PATCH', path, body),
  put: (path, body) => call('PUT', path, body),
  delete: (path) => call('DELETE', path),
}

// The public area's HTTP client. Every call goes to /api/..., which the dev server forwards to
// the backend. Cookies travel with the request because the page and the API share an origin.

async function call(method, path, body) {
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

export const api = {
  get: (path) => call('GET', path),
  post: (path, body) => call('POST', path, body),
}

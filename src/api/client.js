const API_BASE_URL = (
  import.meta.env?.VITE_API_URL || '/api'
).replace(/\/$/, '')

export async function apiRequest(
  path,
  { token, method = 'GET', body, signal, cache, syncKey, syncRevision, timeout = 45000 } = {}
) {
  // Without a limit a dropped connection leaves the save spinning for minutes with nothing
  // on screen to act on. A caller that brings its own signal keeps control of its own wait.
  const abort = signal || (typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeout) : undefined)
  let response
  try {
    response = await fetch(
    `${API_BASE_URL}/${String(path).replace(/^\//, '')}`,
    {
      method,
      signal: abort,
      ...(cache ? { cache } : {}),

      headers: {
        ...(syncKey ? { 'X-Sync-Key': syncKey } : {}),
        ...(syncKey ? { 'X-Sync-Revision': String(syncRevision) } : {}),
        ...(body === undefined
          ? {}
          : { 'Content-Type': 'application/json' }),

        ...(token
          ? { Authorization: `Bearer ${token}` }
          : {}),
      },

      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body) }),
    }
    )
  } catch (error) {
    // fetch only throws when no answer came back at all: no internet, the server asleep, or
    // the wait above ran out. None of those carry a server message, so "Failed to fetch"
    // would be all the shop ever saw.
    const unreachable = new Error(error?.name === 'TimeoutError' || error?.name === 'AbortError'
      ? 'The server took too long to answer. Check the internet connection.'
      : 'Could not reach the server. Check the internet connection.')
    unreachable.offline = true
    throw unreachable
  }

  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    const error = new Error(
      result.error || `Request failed (${response.status}).`
    )
    error.status = response.status
    error.syncRejected = result.syncRejected === true
    if (result.syncRevision != null) error.syncRevision = Number(result.syncRevision)
    throw error
  }

  return result.data ?? result
}

// Authentication
export const signIn = (credentials) =>
  apiRequest('auth/login', {
    method: 'POST',
    body: credentials,
  })

export const registerAccount = (credentials) =>
  apiRequest('auth/register', {
    method: 'POST',
    body: credentials,
  })

export const getBootstrapStatus = () =>
  apiRequest('auth/bootstrap')

export const getCurrentUser = (token) =>
  apiRequest('auth/me', {
    token,
  })

export const changePassword = (token, passwords) =>
  apiRequest('auth/change-password', {
    token,
    method: 'POST',
    body: passwords,
  })

// Workspace
export const getWorkspace = (token) =>
  apiRequest('workspace', {
    token,
    cache: 'no-store',
  })

export const getSaleDayStatus = (token) =>
  apiRequest('sales/day-status', { token })

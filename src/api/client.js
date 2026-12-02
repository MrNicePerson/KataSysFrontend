const API_BASE_URL = (
  import.meta.env?.VITE_API_URL || '/api'
).replace(/\/$/, '')

export async function apiRequest(
  path,
  { token, method = 'GET', body, signal, cache, syncKey, syncRevision } = {}
) {
  const response = await fetch(
    `${API_BASE_URL}/${String(path).replace(/^\//, '')}`,
    {
      method,
      signal,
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

  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    const error = new Error(
      result.error || `Request failed (${response.status}).`
    )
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

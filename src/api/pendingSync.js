import { apiRequest } from './client.js'

// A name for the live queue, not an address that is called: requests go to VITE_API_URL. It keeps
// the first live address for good, because saves waiting on a shop's device are filed under it and
// would be stranded there if it followed the API to a new host.
const LIVE_QUEUE = 'https://katasysbackend.onrender.com/api'
const scope = import.meta.env?.VITE_API_URL ? LIVE_QUEUE : '/api'
const notify = () => window.dispatchEvent(new Event('katasys-sync-status'))

async function withStore(mode, work) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('katasys-pending-sync', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('pending')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('pending', mode)
      const request = work(tx.objectStore('pending'))
      tx.oncomplete = () => resolve(request?.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error || new Error('Local storage was interrupted.'))
    })
  } finally { db.close() }
}

// One entry per save, keyed by the moment it was made, so the queue replays in the order the
// shop actually entered things. An entry written before this queue existed has no id of its
// own and sits on the bare owner key, which the range below still reaches.
const entryKey = (owner, entry) => entry.id ? `${scope}:${owner}:${entry.id}` : `${scope}:${owner}`
const ownerRange = (owner) => IDBKeyRange.bound(`${scope}:${owner}`, `${scope}:${owner}:￿`)
const put = (owner, entry) => withStore('readwrite', (store) => store.put(entry, entryKey(owner, entry)))
const drop = (owner, entry) => withStore('readwrite', (store) => store.delete(entryKey(owner, entry)))

// 401 (the session expired before the queue drained — the token is never stored, so this is
// expected and the save must wait for a fresh sign-in), 408 and 429 are transient and keep
// retrying. Everything else in the 4xx range is the server's final answer about this exact
// request, so replaying it cannot help.
const KEEP_RETRYING_STATUSES = new Set([401, 408, 429])

// A save is given up on when the server (or a direct route reply that never reaches the shared
// error handler) answered with a deterministic client error, or explicitly flagged the save as
// rejected. A dropped connection, a timeout and a 5xx carry no such status and keep retrying.
const isRejected = (error) =>
  error.syncRejected === true
  || (error.status >= 400 && error.status < 500 && !KEEP_RETRYING_STATUSES.has(error.status))

export async function readPendingQueue(owner) {
  const entries = await withStore('readonly', (store) => store.getAll(ownerRange(owner)))
  return (entries || []).filter(Boolean).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
}

const sendEntry = (entry, token) => apiRequest(entry.path, {
  token, method: entry.method, body: entry.body, syncKey: entry.key, syncRevision: entry.revision,
})

export async function saveWithLocalSync(owner, path, options) {
  const createdAt = new Date().toISOString()
  // The entry is written before the request goes out, so a save is never lost between the
  // button and the server. The token is deliberately not stored: it expires, and the queue
  // sends with whoever is signed in when it drains.
  const entry = { id: `${createdAt}-${crypto.randomUUID()}`, key: crypto.randomUUID(), path, method: options.method, body: options.body, revision: options.syncRevision, createdAt }
  await put(owner, entry)
  notify()
  try {
    const result = await sendEntry(entry, options.token)
    await drop(owner, entry)
    notify()
    return result
  } catch (error) {
    // A refusal is the server's considered answer, so the entry goes rather than being
    // retried for ever; the user sees why and can correct the entry.
    if (isRejected(error)) { await drop(owner, entry); notify(); throw error }
    await put(owner, { ...entry, error: error.message })
    notify()
    const waiting = new Error('Saved on this device. It will reach the server by itself once the connection is back.')
    waiting.pendingSync = true
    throw waiting
  }
}

// Sends what is waiting, oldest first, and stops at the first entry that cannot go so the
// order the shop entered things is never shuffled. The lock keeps a second tab from sending
// the same entry at the same time.
export async function flushPendingSync(owner, token) {
  if (!navigator.locks) return false
  return navigator.locks.request(`katasys-sync:${scope}:${owner}`, async () => {
    let sent = 0
    for (const entry of await readPendingQueue(owner)) {
      try {
        await sendEntry(entry, token)
        await drop(owner, entry)
        sent += 1
      } catch (error) {
        if (isRejected(error)) { await drop(owner, entry); notify(); error.droppedSync = true; throw error }
        await put(owner, { ...entry, error: error.message })
        break
      }
    }
    notify()
    return sent > 0
  })
}

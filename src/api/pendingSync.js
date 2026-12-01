import { apiRequest } from './client.js'

const scope = String(import.meta.env?.VITE_API_URL || '/api')
const notify = () => window.dispatchEvent(new Event('katasys-sync-status'))
async function storage(owner, action, value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('katasys-pending-sync', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('pending')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('pending', action === 'get' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('pending')
      const key = `${scope}:${owner}`
      const request = action === 'put' ? store.put(value, key) : store[action](key)
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error || new Error('Local storage was interrupted.'))
    })
  } finally { db.close() }
}
export const readPendingSync = (owner) => storage(owner, 'get')
const lock = (owner, work) => {
  if (!navigator.locks) throw new Error('This browser does not support safe local sync. Use an updated Chrome or Edge.')
  return navigator.locks.request(`katasys-sync:${scope}:${owner}`, work)
}
async function send(owner, token, pending) {
  if (pending.state === 'confirmed') return pending.result
  const result = await apiRequest(pending.path, { token, method: pending.method, body: pending.body, syncKey: pending.key, syncRevision: pending.revision })
  await storage(owner, 'put', { ...pending, state: 'confirmed', result })
  notify()
  return result
}
export async function saveWithLocalSync(owner, path, options) {
  return lock(owner, async () => {
    const signature = JSON.stringify([path, options.method, options.body])
    let pending = await readPendingSync(owner)
    if (pending && pending.signature !== signature) throw new Error('An earlier save is pending. Finish its sync before saving another change.')
    if (!pending) {
      pending = { key: crypto.randomUUID(), path, method: options.method, body: options.body, revision: options.syncRevision, signature, state: 'pending', createdAt: new Date().toISOString() }
      await storage(owner, 'put', pending)
      notify()
    }
    try { return await send(owner, options.token, pending) }
    catch (error) {
      if (error.syncRejected) { await storage(owner, 'delete'); notify(); throw error }
      await storage(owner, 'put', { ...pending, error: error.message })
      notify()
      throw new Error(`Saved on this device; server confirmation pending. ${error.message}`)
    }
  })
}
export async function finishLocalSync(owner, signature) {
  await lock(owner, async () => {
    const pending = await readPendingSync(owner)
    if (pending?.state === 'confirmed' && pending.signature === signature) await storage(owner, 'delete')
    notify()
  })
}
export async function retryLocalSync(owner, token) {
  return lock(owner, async () => {
    const pending = await readPendingSync(owner)
    if (!pending) return false
    try { await send(owner, token, pending) }
    catch (error) { if (error.syncRejected) { await storage(owner, 'delete'); notify() } throw error }
    return true
  })
}

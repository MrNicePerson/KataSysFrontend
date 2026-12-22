import { useEffect, useState, useRef } from 'react'
import { readPendingQueue, flushPendingSync } from '../api/pendingSync.js'

// Waits longer after each failure so a shop with no internet is not hammering the network,
// but comes back quickly when the trouble was only a blip.
const retryDelay = (attempt) => Math.min(30000, 3000 * (2 ** Math.min(attempt, 4)))

export default function SyncStatus({ owner, token, onRecovered }) {
  const [queue, setQueue] = useState([])
  const [error, setError] = useState('')
  // A save the server refused and the queue gave up on. Kept apart from the ordinary, self-
  // clearing status line: a dropped save is lost, so this notice stays until the user dismisses
  // it and is never wiped by the next automatic flush.
  const [dropped, setDropped] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const attempts = useRef(0)
  const flushRef = useRef(() => {})

  const read = () => readPendingQueue(owner).then(setQueue).catch((issue) => setError(issue.message))

  const flush = async () => {
    if (active.current) return
    active.current = true; setBusy(true); setError('')
    let recovered = false
    try {
      recovered = await flushPendingSync(owner, token)
    } catch (issue) {
      // flushPendingSync only throws when it gave up on a save the server refused and dropped
      // it. The entry is gone, so the shop must know this change did not reach the server.
      if (issue.droppedSync) setDropped(`This change was not saved: ${issue.message}`)
      else setError(issue.message)
    }
    // Reloading the workspace is kept out of the catch above, so a failure here never reads as a
    // dropped save (which would push the shop to re-enter something that did reach the server).
    if (recovered) {
      attempts.current = 0
      try { await onRecovered() } catch (issue) { setError(issue.message) }
    }
    active.current = false; setBusy(false); read()
  }
  flushRef.current = flush

  useEffect(() => {
    let live = true
    const refresh = () => readPendingQueue(owner).then((value) => { if (live) setQueue(value) }).catch(() => {})
    refresh()
    const online = () => { attempts.current = 0; flushRef.current() }
    window.addEventListener('katasys-sync-status', refresh)
    window.addEventListener('online', online)
    return () => { live = false; window.removeEventListener('katasys-sync-status', refresh); window.removeEventListener('online', online) }
  }, [owner])

  useEffect(() => {
    if (!queue.length) { attempts.current = 0; return undefined }
    // Nothing waits for the user to press anything: the queue drains on its own.
    const timer = setTimeout(() => { attempts.current += 1; flushRef.current() }, retryDelay(attempts.current))
    return () => clearTimeout(timer)
  }, [queue, token])

  if (!queue.length && !error && !dropped) return null
  const stuck = queue.find((entry) => entry.error)
  return <aside role="status" className="mx-auto max-w-[1680px] p-4 text-sm bg-amber-50 text-amber-900">
    {queue.length > 0 && <>
      <strong>Saved on this device — sending to the server{busy ? '…' : ' by itself.'}</strong>
      <span className="ml-2">{queue.length} change{queue.length === 1 ? '' : 's'} waiting</span>
      <button type="button" disabled={busy} onClick={() => { attempts.current = 0; flush() }} className="ml-3 rounded border px-3 py-1 disabled:opacity-50">{busy ? 'Sending…' : 'Send now'}</button>
    </>}
    {dropped && <p role="alert" className="font-medium">
      {dropped}
      <button type="button" onClick={() => setDropped('')} className="ml-3 rounded border border-amber-300 px-2 py-0.5 text-amber-900">Dismiss</button>
    </p>}
    {(error || stuck?.error) && <p role="alert">
      {error || stuck.error}
      {error && <button type="button" onClick={() => setError('')} className="ml-3 rounded border border-amber-300 px-2 py-0.5 text-amber-900">Dismiss</button>}
    </p>}
  </aside>
}

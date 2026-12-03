import { useEffect, useState, useRef } from 'react'
import { readPendingQueue, flushPendingSync } from '../api/pendingSync.js'

// Waits longer after each failure so a shop with no internet is not hammering the network,
// but comes back quickly when the trouble was only a blip.
const retryDelay = (attempt) => Math.min(30000, 3000 * (2 ** Math.min(attempt, 4)))

export default function SyncStatus({ owner, token, onRecovered }) {
  const [queue, setQueue] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const attempts = useRef(0)
  const flushRef = useRef(() => {})

  const read = () => readPendingQueue(owner).then(setQueue).catch((issue) => setError(issue.message))

  const flush = async () => {
    if (active.current) return
    active.current = true; setBusy(true); setError('')
    try {
      if (await flushPendingSync(owner, token)) { attempts.current = 0; await onRecovered() }
    } catch (issue) { setError(issue.message) }
    finally { active.current = false; setBusy(false); read() }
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

  if (!queue.length && !error) return null
  const stuck = queue.find((entry) => entry.error)
  return <aside role="status" className="mx-auto max-w-[1680px] p-4 text-sm bg-amber-50 text-amber-900">
    {queue.length > 0 && <>
      <strong>Saved on this device — sending to the server{busy ? '…' : ' by itself.'}</strong>
      <span className="ml-2">{queue.length} change{queue.length === 1 ? '' : 's'} waiting</span>
      <button type="button" disabled={busy} onClick={() => { attempts.current = 0; flush() }} className="ml-3 rounded border px-3 py-1 disabled:opacity-50">{busy ? 'Sending…' : 'Send now'}</button>
    </>}
    {(error || stuck?.error) && <p role="alert">{error || stuck.error}</p>}
  </aside>
}

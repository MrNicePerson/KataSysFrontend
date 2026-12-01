import { useEffect, useState, useRef } from 'react'
import { readPendingSync, retryLocalSync, finishLocalSync } from '../api/pendingSync.js'

export default function SyncStatus({ owner, token, onRecovered }) {
  const [pending, setPending] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const recover = async () => {
    if (active.current) return
    active.current = true; setBusy(true); setError('')
    try {
      const queued = await readPendingSync(owner)
      if (queued && await retryLocalSync(owner, token)) {
        await onRecovered()
        await finishLocalSync(owner, queued.signature)
      }
    } catch (issue) { setError(issue.message) }
    finally { active.current = false; setBusy(false); readPendingSync(owner).then(setPending).catch(() => {}) }
  }
  useEffect(() => {
    let live = true
    const read = () => readPendingSync(owner).then((value) => { if (live) setPending(value) }).catch((issue) => { if (live) setError(issue.message) })
    read()
    const online = async () => { const value = await readPendingSync(owner); if (value?.error) recover() }
    window.addEventListener('katasys-sync-status', read)
    window.addEventListener('online', online)
    return () => { live = false; window.removeEventListener('katasys-sync-status', read); window.removeEventListener('online', online) }
  }, [owner, token])
  if (!pending && !error) return null
  return <aside role="status" className="mx-auto max-w-[1680px] p-4 text-sm bg-amber-50 text-amber-900">
    {pending && <><strong>{pending.state === 'confirmed' ? 'Saved on server — refreshing data.' : 'Saved on this device — sync pending.'}</strong><span className="ml-2">{pending.path}</span><button type="button" disabled={busy} onClick={recover} className="ml-3 rounded border px-3 py-1 disabled:opacity-50">{busy ? 'Syncing…' : 'Resume sync'}</button></>}
    {(error || pending?.error) && <p role="alert">{error || pending.error}</p>}
  </aside>
}

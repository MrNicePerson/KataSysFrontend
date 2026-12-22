import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { saveWithLocalSync, readPendingQueue, flushPendingSync } from './pendingSync.js'

function useBrowser(t) {
  const queues = new Map()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() })
  Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, value: { request(name, work) {
    const job = (queues.get(name) || Promise.resolve()).then(work)
    queues.set(name, job.catch(() => {}))
    return job
  } } })
  const calls = []
  const state = { offline: true }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    if (state.offline) throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify({ data: { id: 'saved-1' } }), { status: 200 })
  })
  return { calls, state }
}

test('a save that cannot reach the server is kept and sent later with the same key', async (t) => {
  const { calls, state } = useBrowser(t)
  const owner = 'owner-queue'

  await assert.rejects(
    saveWithLocalSync(owner, 'customers/a/payments', { token: 'secret', method: 'POST', body: { amount: 100 } }),
    /It will reach the server by itself/,
  )
  const [held] = await readPendingQueue(owner)
  assert.equal(held.body.amount, 100)
  assert.equal(JSON.stringify(held).includes('secret'), false, 'the token is never written to disk')

  state.offline = false
  assert.equal(await flushPendingSync(owner, 'fresh-token'), true)
  assert.equal(calls[1].options.headers['X-Sync-Key'], calls[0].options.headers['X-Sync-Key'], 'the server can tell it is the same save')
  assert.equal(calls[1].options.headers.Authorization, 'Bearer fresh-token', 'it goes with whoever is signed in now')
  assert.deepEqual(await readPendingQueue(owner), [], 'a confirmed save leaves the queue')
  assert.equal(await flushPendingSync(owner, 'fresh-token'), false)
})

test('one stuck save no longer blocks the next one, and the queue keeps its order', async (t) => {
  const { calls, state } = useBrowser(t)
  const owner = 'owner-many'

  for (const path of ['sales', 'orders', 'expenses']) {
    await assert.rejects(saveWithLocalSync(owner, path, { token: 'secret', method: 'POST', body: { path } }), /It will reach the server/)
  }
  const waiting = await readPendingQueue(owner)
  assert.deepEqual(waiting.map((entry) => entry.path), ['sales', 'orders', 'expenses'], 'oldest first')

  state.offline = false
  calls.length = 0
  await flushPendingSync(owner, 'token')
  assert.deepEqual(calls.map((call) => String(call.url).split('/').pop()), ['sales', 'orders', 'expenses'], 'they go in the order they were entered')
  assert.deepEqual(await readPendingQueue(owner), [])
  assert.deepEqual(await readPendingQueue('somebody-else'), [], 'another user sees nothing of this queue')
})

test('a save the server refuses is dropped instead of being retried for ever', async (t) => {
  useBrowser(t)
  const owner = 'owner-refused'
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Not enough available stock.', syncRejected: true }), { status: 400 }))

  await assert.rejects(saveWithLocalSync(owner, 'sales', { token: 'secret', method: 'POST', body: {} }), /Not enough available stock/)
  assert.deepEqual(await readPendingQueue(owner), [], 'the user can correct the entry and save again')
})

test('a deterministic 4xx with no rejected flag is still dropped (covers direct route replies)', async (t) => {
  useBrowser(t)
  const owner = 'owner-403'
  // A plain 403 body — the shape a route that answers before the shared error handler sends.
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Only an administrator can edit a saved daily opening.' }), { status: 403 }))

  await assert.rejects(saveWithLocalSync(owner, 'daily-closing', { token: 'secret', method: 'POST', body: { type: 'opening' } }), /administrator/)
  assert.deepEqual(await readPendingQueue(owner), [], 'a permanent refusal does not stay stuck for ever')
})

test('an expired session (401) is kept and retried, never dropped', async (t) => {
  useBrowser(t)
  const owner = 'owner-401'
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Invalid or expired token.' }), { status: 401 }))

  await assert.rejects(saveWithLocalSync(owner, 'sales', { token: 'stale', method: 'POST', body: {} }), /It will reach the server/)
  const [held] = await readPendingQueue(owner)
  assert.equal(held.path, 'sales', 'the save waits for a fresh sign-in instead of being lost')
})

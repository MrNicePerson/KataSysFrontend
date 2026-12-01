import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { saveWithLocalSync, readPendingSync, retryLocalSync, finishLocalSync } from './pendingSync.js'

test('pending saves survive network loss, replay the same key and only clear after confirmation', async (t) => {
  const queues = new Map()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() })
  Object.defineProperty(globalThis.navigator, 'locks', { configurable: true, value: { request(name, work) {
    const job = (queues.get(name) || Promise.resolve()).then(work)
    queues.set(name, job.catch(() => {}))
    return job
  } } })
  const calls = []
  let offline = true
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    if (offline) throw new TypeError('Connection lost')
    return new Response(JSON.stringify({ data: { id: 'saved-1' } }), { status: 200 })
  })
  const owner = 'test-owner'
  const body = { amount: 100 }
  await assert.rejects(saveWithLocalSync(owner, 'customers/a/payments', { token: 'secret', method: 'POST', body }), /confirmation pending/)
  const pending = await readPendingSync(owner)
  assert.equal(pending.body.amount, 100)
  assert.equal(JSON.stringify(pending).includes('secret'), false)
  await assert.rejects(saveWithLocalSync(owner, 'customers/b/payments', { token: 'secret', method: 'POST', body }), /earlier save/)
  assert.equal(calls.length, 1)
  offline = false
  await retryLocalSync(owner, 'new-token')
  assert.equal(calls[0].options.headers['X-Sync-Key'], calls[1].options.headers['X-Sync-Key'])
  assert.equal(calls[1].options.headers.Authorization, 'Bearer new-token')
  assert.equal((await readPendingSync(owner)).state, 'confirmed')
  await retryLocalSync(owner, 'new-token')
  assert.equal(calls.length, 2, 'confirmed requests do not send again')
  await finishLocalSync(owner, 'wrong-signature')
  assert.ok(await readPendingSync(owner))
  await finishLocalSync(owner, pending.signature)
  assert.equal(await readPendingSync(owner), undefined)
  assert.equal(await readPendingSync('other-user'), undefined)
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Insufficient stock', syncRejected: true }), { status: 400 }))
  await assert.rejects(saveWithLocalSync(owner, 'sales', { token: 'secret', method: 'POST', body }), /Insufficient stock/)
  assert.equal(await readPendingSync(owner), undefined, 'definitively rejected commands allow correction')
})

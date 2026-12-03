import test from 'node:test'
import assert from 'node:assert/strict'
import { apiRequest } from './client.js'

test('a rejected sync carries the current revision back so the device can catch up', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(
    JSON.stringify({ error: 'Data changed since this form was loaded. Refresh and review the entry before saving again.', syncRejected: true, syncRevision: 42 }),
    { status: 400 },
  ))

  const error = await apiRequest('sales', { token: 'secret', method: 'POST', body: {}, syncKey: 'key', syncRevision: 7 })
    .then(() => null, (thrown) => thrown)

  assert.match(error.message, /Data changed since this form was loaded/)
  assert.equal(error.syncRejected, true)
  assert.equal(error.syncRevision, 42)
})

test('a request that never reaches the server says so in plain words', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch') })
  const offline = await apiRequest('sales', { token: 'secret', method: 'POST', body: {} }).then(() => null, (thrown) => thrown)
  assert.match(offline.message, /Could not reach the server/)
  assert.equal(offline.offline, true)
  assert.ok(!offline.message.includes('Failed to fetch'), 'the browser wording never reaches the shop')

  t.mock.method(globalThis, 'fetch', async () => { throw Object.assign(new Error('aborted'), { name: 'TimeoutError' }) })
  const slow = await apiRequest('sales', { token: 'secret', method: 'POST', body: {} }).then(() => null, (thrown) => thrown)
  assert.match(slow.message, /took too long/)
})

test('an ordinary failure leaves no revision to act on', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Not enough available stock for Nureh Premier.' }), { status: 400 }))

  const error = await apiRequest('sales', { token: 'secret', method: 'POST', body: {} }).then(() => null, (thrown) => thrown)

  assert.equal(error.syncRejected, false)
  assert.equal(error.syncRevision, undefined)
})

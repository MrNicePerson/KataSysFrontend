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

test('an ordinary failure leaves no revision to act on', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Not enough available stock for Nureh Premier.' }), { status: 400 }))

  const error = await apiRequest('sales', { token: 'secret', method: 'POST', body: {} }).then(() => null, (thrown) => thrown)

  assert.equal(error.syncRejected, false)
  assert.equal(error.syncRevision, undefined)
})

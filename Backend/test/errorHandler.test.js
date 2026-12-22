import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorHandler } from '../src/middleware/errorHandler.js'

// A tiny stand-in for the Express response so we can read back status and body.
function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
  }
}

const run = (err) => {
  const res = fakeRes()
  errorHandler(err, {}, res, () => {})
  return res
}

test('a permission refusal (403) is marked syncRejected so the queue drops it', () => {
  const err = Object.assign(new Error('Only an administrator can edit a saved daily opening.'), { status: 403 })
  const res = run(err)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.syncRejected, true)
})

test('a plain business error defaults to 400 and is marked syncRejected', () => {
  const res = run(new Error('Not enough available stock.'))
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.syncRejected, true)
})

test('a not-found error is 404 and syncRejected', () => {
  const res = run(new Error('That record could not be found.'))
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.syncRejected, true)
})

test('an expired session (401) is NOT syncRejected, so the save keeps retrying', () => {
  const err = Object.assign(new Error('Invalid or expired token.'), { status: 401 })
  const res = run(err)
  assert.equal(res.statusCode, 401)
  assert.notEqual(res.body.syncRejected, true)
})

test('a database connection failure becomes 503 and is NOT syncRejected', () => {
  const err = Object.assign(new Error('connect ECONNREFUSED'), { name: 'MongooseServerSelectionError' })
  const res = run(err)
  assert.equal(res.statusCode, 503)
  assert.notEqual(res.body.syncRejected, true)
})

test('a Mongoose buffering timeout (DB down, default buffering) is 503 and NOT syncRejected', () => {
  const err = Object.assign(new Error('Operation `sales.insertOne()` buffering timed out after 10000ms'), { name: 'MongooseError' })
  const res = run(err)
  assert.equal(res.statusCode, 503)
  assert.notEqual(res.body.syncRejected, true)
})

test('a deterministic MongoServerError (e.g. duplicate key) stays 400 and syncRejected', () => {
  const err = Object.assign(new Error('E11000 duplicate key error'), { name: 'MongoServerError', code: 11000 })
  const res = run(err)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.syncRejected, true)
})

test('an AggregateError wrapping a DB outage is 503 and NOT syncRejected', () => {
  const inner = Object.assign(new Error('server selection timed out'), { name: 'MongooseServerSelectionError' })
  const rollback = new Error('journal write failed')
  const err = new AggregateError([inner, rollback], 'Recovery save failed')
  const res = run(err)
  assert.equal(res.statusCode, 503)
  assert.notEqual(res.body.syncRejected, true)
})

test('a bulk duplicate key (insertMany ordered:false) stays a refusal, not a 503', () => {
  const err = Object.assign(new Error('E11000 duplicate key'), { name: 'MongoBulkWriteError', code: 11000 })
  const res = run(err)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.syncRejected, true)
})

test('a transient network code becomes 503 and is NOT syncRejected', () => {
  const err = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
  const res = run(err)
  assert.equal(res.statusCode, 503)
  assert.notEqual(res.body.syncRejected, true)
})

test('rate limiting (429) keeps retrying', () => {
  const err = Object.assign(new Error('Too many requests.'), { status: 429 })
  const res = run(err)
  assert.equal(res.statusCode, 429)
  assert.notEqual(res.body.syncRejected, true)
})

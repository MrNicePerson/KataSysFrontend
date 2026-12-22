export function notFound(req, res, next) {
  res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` })
}

// A flaky or unreachable database is transient: the save should be kept and tried again, not
// thrown away. With Mongoose's default command buffering, a database that is down surfaces as a
// buffering timeout (name "MongooseError") or a connection error, so every Mongo*/Mongoose*
// name is treated as transient. The one deterministic exception is MongoServerError (e.g. a
// duplicate key, code 11000), which replaying cannot fix, so it stays a refusal. Erring toward
// "retry" here is the safe direction: a save is never dropped for a blip.
const TRANSIENT_ERROR_CODES = new Set([
  'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'ENOTFOUND',
])
// 401 must stay transient: the offline queue sends with whoever is signed in when it drains
// (the token is never stored), so a session that expired before the drain gives 401, and a
// valid save must not be dropped for it. 408 and 429 are transient by definition.
const TRANSIENT_STATUSES = new Set([401, 408, 429])

const isTransient = (err) => {
  if (!err || typeof err !== 'object') return false
  // A duplicate key is deterministic even though it arrives as a Mongo* error (insertMany uses
  // { ordered: false }, so it surfaces as MongoBulkWriteError): replaying it cannot help, so it
  // must stay a refusal. Check this before the name test below.
  if (err.code === 11000) return false
  if (Array.isArray(err.writeErrors) && err.writeErrors.some((w) => w?.code === 11000)) return false
  const name = String(err.name || '')
  if (name === 'MongoServerError') return false
  if (/^Mongo/.test(name) || TRANSIENT_ERROR_CODES.has(err.code)) return true
  // A save whose rollback also failed during an outage is thrown as an AggregateError, and other
  // errors may wrap the real cause. Look inside so an outage is never mistaken for a refusal.
  if (Array.isArray(err.errors) && err.errors.some(isTransient)) return true
  if (err.cause && isTransient(err.cause)) return true
  return false
}

export function errorHandler(err, req, res, next) {
  const message = err.message || 'Unexpected server error'
  const status = err.status || (isTransient(err) ? 503
    : message.includes('could not be found') || message.includes('not found') ? 404 : 400)
  if (process.env.NODE_ENV !== 'test') console.error(err)
  const body = { error: message }
  // A deterministic 4xx is the server's considered answer about this exact request: replaying
  // it unchanged will keep failing. Tell the offline queue to stop retrying and drop the entry
  // (the user is shown why) instead of leaving it stuck for ever and blocking the saves behind
  // it. Transient statuses and 5xx keep retrying.
  if (status >= 400 && status < 500 && !TRANSIENT_STATUSES.has(status)) body.syncRejected = true
  res.status(status).json(body)
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
}

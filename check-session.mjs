/** Sessions, forms and repeated requests. Run by check-api.mjs. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from './src/lib/api.js'
import { changedFields, endsSoon, renewalDue, signedOut } from './src/lib/session.js'

const MINUTE = 60e3

test('only a refused token signs a person out', async () => {
  const answer = async fetching => {
    globalThis.fetch = fetching
    return signedOut(await api.get('/api/v1/auth/me').catch(error => error))
  }
  assert.equal(await answer(async () => { throw new TypeError('no network') }), false)
  assert.equal(await answer(async () => Response.json({}, { status: 503 })), false)
  assert.equal(await answer(async () => new Response('<h1>Bad gateway</h1>', { status: 502 })), false)
  assert.equal(await answer(async () => Response.json({}, { status: 401 })), true)
})

test('a session is renewed for someone who works, and for nobody else', () => {
  const at = (now, active, renewed = 0) => renewalDue({ now: now * MINUTE, active: active * MINUTE, renewed: renewed * MINUTE })
  assert.equal(at(50, 49), true, 'typed for 50 minutes without asking the server anything')
  assert.equal(at(4, 3), false, 'renewed a moment ago')
  assert.equal(at(90, 30, 30), false, 'nothing done since the last renewal')
})

test('the end of the longest session is announced in time', () => {
  assert.equal(endsSoon(0, 14 * MINUTE), true)
  assert.equal(endsSoon(0, 16 * MINUTE), false)
  assert.equal(endsSoon(0, null), false)
})

test('an edit sends only what the person changed', () => {
  const shown = { workshop_code: 'A', hourly_rate: 12, username: 'old', is_active: true }
  assert.deepEqual(changedFields(shown, { ...shown, workshop_code: 'B' }), { workshop_code: 'B' })
  assert.deepEqual(changedFields(shown, { ...shown, username: '', is_active: false }), { username: null, is_active: false })
  assert.deepEqual(changedFields(shown, { ...shown }), {})
})

test('a repeated request carries the same key', async () => {
  const keys = []
  globalThis.fetch = async (_, options) => { keys.push(options.headers['Idempotency-Key']); return Response.json({}) }
  await api.post('/api/v1/stores/transfer', {}, { key: 'one-form' })
  await api.post('/api/v1/stores/transfer', {})
  assert.deepEqual(keys, ['one-form', undefined])
})

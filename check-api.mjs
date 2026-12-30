import { totals, groups, placeKey } from './src/desk/inventory.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from './src/lib/api.js'
import './check-session.mjs'

globalThis.window = { location: { origin: 'http://127.0.0.1:8099' }, isSecureContext: true }
globalThis.sessionStorage = { getItem: () => null }

test('outside origins and paths never reach fetch', async () => {
  let calls = 0
  globalThis.fetch = async () => { calls++ }
  for (const path of ['https://invalid.example/api/v1/leases', '//invalid.example',
    '/api/v1/../../assets/script.js', '/other', '/api/v1/%2e%2e/other']) {
    await assert.rejects(api.get(path), { status: 400 })
  }
  assert.equal(calls, 0)
})

test('local calls reject redirects and bypass caches', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url.origin, window.location.origin)
    assert.equal(options.redirect, 'error')
    assert.equal(options.mode, 'same-origin')
    assert.equal(options.cache, 'no-store')
    return Response.json({ ok: true })
  }
  assert.deepEqual(await api.get('/api/v1/leases'), { ok: true })
})

test('validation messages identify the rejected field', async () => {
  globalThis.fetch = async () => Response.json({
    problems: [{field:'expiry_date', problem:'Required'}],
  }, { status: 422 })
  await assert.rejects(api.post('/api/v1/leases', {}), /expiry_date.*Required/)
})

test('approval problems remain readable', async () => {
  globalThis.fetch = async () => Response.json({
    detail: { problems:['No units','No payment scheme'] },
  }, { status: 422 })
  await assert.rejects(api.post('/api/v1/leases/1/submit'), /No units.*No payment scheme/)
})

test('a deployed hostname may call its own same-origin API', async () => {
  // V1.5 and earlier refused this: the guard demanded a localhost hostname, so
  // the shipped build could not talk to its own API behind a real hostname.
  const origin = window.location.origin
  let seen = null
  globalThis.fetch = async (url) => {
    seen = url
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({}) }
  }
  try {
    window.location.origin = 'https://leasing.example.com'
    await api.get('/api/v1/leases')
    assert.equal(seen.origin, 'https://leasing.example.com')
    assert.equal(seen.pathname, '/api/v1/leases')
  } finally {
    window.location.origin = origin
  }
})

test('a deployed page still cannot reach any other origin', async () => {
  // This is the property that protects the data, and it is unchanged: whatever
  // host serves the page, a request to a different origin never reaches fetch.
  const origin = window.location.origin
  let calls = 0
  globalThis.fetch = async () => { calls++ }
  try {
    window.location.origin = 'https://leasing.example.com'
    for (const path of ['https://outside.invalid/api/v1/leases', '//outside.invalid/api/v1/leases']) {
      await assert.rejects(api.get(path), { status: 400 })
    }
    assert.equal(calls, 0)
  } finally {
    window.location.origin = origin
  }
})

test('an insecure context sends nothing, so a token cannot travel in clear', async () => {
  const secure = window.isSecureContext
  const origin = window.location.origin
  let calls = 0
  globalThis.fetch = async () => { calls++ }
  try {
    window.location.origin = 'http://leasing.example.com'
    window.isSecureContext = false
    await assert.rejects(api.get('/api/v1/leases'), { status: 400 })
    assert.equal(calls, 0)
  } finally {
    window.isSecureContext = secure
    window.location.origin = origin
  }
})
test('rental totals, area and location grouping exclude sold stock without losing the sold column',()=>{
  const stock = [
    {status:'O',units:2,area:'90.50'},
    {status:'B',units:1,area:'12.10'},
    {status:'V',units:1,area:'10.25'},
    {status:'F',units:1,area:'8.00'},
    {status:'S',units:1,area:'55.20'},
  ].map(r=>({...r,missing_area:0,location_code:'001',property_id:'P1'}))
  const n=totals(stock)
  assert.equal(n.stock,5)
  assert.equal(n.S,1)
  assert.equal(n.area,12085)
  assert.equal(n.letArea,9050)
  assert.equal(n.freeArea,1025)
  assert.equal(groups([...stock,{...stock[0],property_id:'P2'}],placeKey).length,2)
})

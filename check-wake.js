import assert from 'node:assert/strict'

const slug = process.argv[2]
if (!slug || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
  throw new Error('Usage: node check-wake.js YOUR-APP-SLUG')
}

const url = `https://${slug}.gregale.app/sample`
const samples = []
for (let i = 1; i <= 2; i++) {
  const before = performance.now()
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  assert.equal(res.status, 200)
  const result = await res.json()
  const elapsedMs = Math.round(performance.now() - before)
  assert.equal(result.total, 36)
  for (const id of [result.sample, result.instance]) assert.match(id, /^[\da-f-]{36}$/)
  samples.push(result)
  console.log(JSON.stringify({ request: i, status: res.status, total: result.total, elapsedMs }))
}
assert.notEqual(samples[0].sample, samples[1].sample)
console.log(JSON.stringify({
  distinctSamples: true,
  sameStartupMarker: samples[0].instance === samples[1].instance
}))

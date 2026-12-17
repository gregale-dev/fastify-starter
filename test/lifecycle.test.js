import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const server = fileURLToPath(new URL('../server.js', import.meta.url))

for (const signal of ['SIGTERM', 'SIGINT']) {
  test(`${signal} drains a request already inside the handler`, { timeout: 10000 }, async t => {
    const worker = spawn(process.execPath, [server], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit']
    })
    const exited = once(worker, 'exit')
    t.after(() => {
      if (worker.exitCode === null && worker.signalCode === null) worker.kill('SIGKILL')
    })
    const lines = createInterface({ input: worker.stdout })
    const seen = []
    lines.on('line', line => {
      const record = JSON.parse(line)
      seen.push(record)
      // Synchronize on entry to the handler, never a guessed sleep.
      if (record.event === 'sample.started') worker.kill(signal)
    })
    const [ready] = await Promise.race([
      once(lines, 'line'),
      exited.then(([code]) => { throw new Error('Server stopped before listening, exit ' + code) })
    ])
    const { address } = JSON.parse(ready)
    const health = await fetch(address + '/checks/ready')
    assert.equal(health.status, 200)
    assert.deepEqual(await health.json(), { ready: true })
    const res = await fetch(address + '/sample')
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    assert.equal(res.headers.get('connection'), 'close')
    const result = await res.json()
    assert.equal(result.total, 36)
    assert.equal(result.sample, seen[1].sample)
    assert.deepEqual(await exited, [0, null])
    assert.deepEqual(seen.map(row => row.event), [
      'server.ready', 'sample.started', 'server.draining', 'sample.sent', 'server.closed'
    ])
    assert.equal(seen[2].signal, signal)
    assert.equal(seen[3].status, 200)
  })
}

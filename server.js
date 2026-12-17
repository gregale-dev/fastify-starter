import Fastify from 'fastify'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

const app = Fastify({ forceCloseConnections: 'idle' })
const instance = randomUUID()
const event = (name, fields = {}) => console.log(JSON.stringify({ event: name, ...fields }))

let draining = false
app.addHook('onSend', async (_request, reply, payload) => {
  // In HTTP/1.1 an active socket can become idle after close() starts.
  if (draining) reply.header('Connection', 'close')
  return payload
})

app.get('/healthz', async () => ({ ok: true }))
app.get('/checks/ready', async () => ({ ready: true }))

app.get('/sample', async (_request, reply) => {
  // Both the delay and the result are synthetic. No remote dependencies.
  const sample = randomUUID()
  event('sample.started', { sample })
  await wait(600)
  reply.header('Cache-Control', 'no-store')
  return { sample, instance, total: 21 + 15 }
})

app.addHook('onResponse', async (request, reply) => {
  if (request.routeOptions.url === '/sample') {
    event('sample.sent', { status: reply.statusCode })
  }
})
app.addHook('onClose', async () => event('server.closed'))

async function shutdown (signal) {
  if (draining) return
  draining = true
  event('server.draining', { signal })
  try {
    await app.close()
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  }
}

const address = await app.listen({
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? '0.0.0.0'
})
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => shutdown(signal))
}
event('server.ready', { address })

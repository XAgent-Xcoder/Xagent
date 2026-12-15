// Manual integration fixture: tsx tests/watch-swift-loopback.mts <compiled SecureRelay.swift test>
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { createRemoteServer } from '../src/server.js'
import { createControlFrame, SecureMessageCodec, decodeMessage, encodeMessage } from '@dsh-remote/protocol'
import { RpcRouter } from '../../../packages/plugin/src/rpc-router.js'
import { HarnessRemoteBridge } from '../../../packages/plugin/src/harness-remote-bridge.js'

const mode = process.argv[3] ?? 'frames'
assert(['frames', 'list', 'history'].includes(mode))
const history = mode === 'history'
const list = history || mode === 'list'
let dispatched = 0
const unavailable = (): never => { throw new Error('Unexpected fixture operation') }
const bridge = new HarnessRemoteBridge({
  supportsCarrier: true, invoke: unavailable, open: unavailable, failure: unavailable,
  async dispatch(endpoint, payload) {
    if (history && dispatched === 1) {
      assert.equal(endpoint, 'session/page')
      assert.deepEqual(payload, { args: { request: { address: { kind: 'session', sessionId: 'fixture-root' }, throughSeq: 27, maxMessages: 10 } } })
      dispatched++
      const content = [{ type: 'reasoning', text: 'not visible' }, { type: 'text', text: '表'.repeat(33000) }]
      return { ok: true, value: { hasMore: true, records: [
        { event: { seq: 21, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '查看进度' }] } } },
        { event: { seq: 23, type: 'tool/result', data: { text: 'not visible' } } },
        { event: { seq: 27, type: 'assistant/message', data: { message: { role: 'assistant', content } } } },
      ] } }
    }
    assert.equal(endpoint, 'session/list')
    assert.deepEqual(payload, { args: { _request: {} } })
    dispatched++
    return { ok: true, value: { items: [
      { sessionId: 'fixture-root', running: true, projections: { kind: 'sequenced', asOfSeq: 27, values: { title: '离机查看' } } },
      { sessionId: 'child', origin: 'subagent' }, { sessionId: 'empty', blank: true },
    ] } }
  },
}, unavailable)
const router = new RpcRouter(1, undefined, undefined, bridge, () => ['harness.remote.v3'])
import { generateKeyPair, NoiseIkSession, createNoisePrologue, fromBase64Url, toBase64Url } from '../../../packages/crypto/src/index.js'

const executable = process.argv[2]
assert(executable)
const dir = mkdtempSync(join(tmpdir(), 'watch-loopback-'))
const account = 'test@example.test', password = randomUUID()
const app = createRemoteServer({ account, password, publicUrl: 'http://localhost:8080', dataFile: join(dir, 'state.json'), watchRelay: true })
async function listen(server: Server) {
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  return (server.address() as { port: number }).port
}
const port = await listen(app.server)
const base = `http://127.0.0.1:${port}/api/v1`
async function post(path: string, data: unknown, token?: string) {
  const res = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(data) })
  assert.equal(res.status, 200)
  return await res.json() as Record<string, string>
}
const { token } = await post('/auth/login', { email: account, password })
const host = randomUUID(), client = randomUUID(), keys = generateKeyPair()
function register(deviceId: string, role: string, platform: string, identityKey: string) {
  return post('/devices/register', { v: 1, device: { deviceId, name: 'fixture', role, platform, identityKey, clientVersion: '0.7.1-xagent.16' } }, token)
}
const registered = await register(host, 'host', 'darwin', keys.publicKey)
const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/v1/connect`)
await once(ws, 'open')
function send(type: Parameters<typeof createControlFrame>[0], payload: object) { ws.send(JSON.stringify(createControlFrame(type, payload))) }
send('hello', { role: 'host', deviceId: host, accessToken: registered.accessToken, protocols: [1], capabilities: ['transport.relay'], clientVersion: '0.7.1-xagent.16' })
assert.equal(JSON.parse(String((await once(ws, 'message'))[0])).type, 'hello.ack')
let noise: NoiseIkSession | undefined, packets = 0
ws.on('message', async raw => {
  const { type, payload } = JSON.parse(raw.toString())
  const { connectionId } = payload
  if (type === 'ping') send('pong', { nonce: payload.nonce })
  if (type === 'connect.incoming') {
    assert.equal(payload.clientDeviceId, client)
    noise = new NoiseIkSession({ role: 'responder', localPrivateKey: keys.privateKey, localPublicKey: keys.publicKey, remotePublicKey: payload.clientIdentityKey, prologue: createNoisePrologue(connectionId, host, client) })
    send('connect.accepted', { connectionId })
  } else if (type === 'secure.handshake') {
    noise!.readHandshake(fromBase64Url(payload.data))
    send('secure.handshake', { connectionId, targetDeviceId: client, step: 2, data: toBase64Url(noise!.writeHandshake()) })
  } else if (type === 'relay') {
    assert.equal(payload.counter, packets)
    const plain = noise!.decrypt(fromBase64Url(payload.ciphertext))
    let reply: Uint8Array
    if (list) {
      const request = decodeMessage(plain)
      assert.equal((request.payload as { method: string }).method, packets === 0 ? 'harness.transport.describe' : 'harness.remote.call')
      const response = await router.handle(request)
      assert.equal(response.type, 'rpc.response')
      reply = encodeMessage(response)
    } else {
      assert.equal(Buffer.from(plain).toString(), `request-${packets}`)
      reply = Buffer.from(`response-${packets}` + '表'.repeat(packets * 33000))
    }
    const frames = new SecureMessageCodec().encode(reply)
    const fragmented = history ? packets === 2 : !list && packets === 1
    assert.equal(frames.length, fragmented ? 3 : 1)
    for (const frame of frames) {
      const counter = Number(noise!.sendingCounter())
      send('relay', { connectionId, targetDeviceId: client, counter, ciphertext: toBase64Url(noise!.encrypt(frame)) })
    }
    packets++
  }
})
const fixture = createServer(async (req, res) => {
  assert.equal(req.url, '/fixture')
  let value = ''
  for await (const chunk of req) value += chunk
  const device = await register(client, 'client', 'watchos', value)
  res.end(JSON.stringify({ client, host, token: device.accessToken, pin: Buffer.from(fromBase64Url(keys.publicKey)).toString('base64') }))
})
try {
  const registration = await listen(fixture)
  const child = spawn(executable, [String(registration), String(port), mode], { timeout: 30000, stdio: 'inherit' })
  const [code] = await once(child, 'exit')
  assert.equal(code, 0); assert.equal(packets, history ? 3 : 2); assert(!app.gateway.peers.has(client))
  assert.equal(dispatched, history ? 2 : list ? 1 : 0)
} finally {
  fixture.close(); fixture.closeAllConnections(); ws.terminate(); await app.close()
}

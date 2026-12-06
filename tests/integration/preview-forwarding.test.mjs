import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { connect } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import WebSocket from 'next/dist/compiled/ws/index.js'
import { previewRequestHeaders, previewResponseDiagnostic } from '../../scripts/preview-forwarding.mjs'
import { subscribePreview, transportFailure } from '../../scripts/preview-realtime.mjs'

const origin = 'https://regression-codespace-3400.app.github.dev'

test('Codespaces-style forwarding preserves same-origin admission and denies cross-origin requests', async t => {
  const placeholder = createServer().listen(0, '127.0.0.1')
  await once(placeholder, 'listening')
  const port = placeholder.address().port
  await new Promise(resolve => placeholder.close(resolve))

  const code = randomBytes(32).toString('base64url')
  const realtime = new WebSocket.Server({ host: '127.0.0.1', port: 55471 })
  await once(realtime, 'listening')
  t.after(() => {
    for (const client of realtime.clients) client.terminate()
    realtime.close()
  })
  realtime.on('connection', (socket, req) => {
    socket.send(req.headers.origin === 'http://localhost:3000' ? 'preview-upstream' : 'unexpected-origin')
  })
  const gateway = spawn(process.execPath, ['scripts/protected-preview.mjs'], {
    env: { ...process.env, UNFOLD_PREVIEW_ORIGIN: origin, UNFOLD_PREVIEW_ACCESS_CODE: code,
      UNFOLD_PREVIEW_PORT: String(port), UNFOLD_PREVIEW_API_PORT: '55471' },
    stdio: 'ignore',
  })
  t.after(() => gateway.kill())
  const gate = '/__preview-access'
  function forwarded(req) {
    const headers = { ...req.headers, 'x-forwarded-host': new URL(origin).host, 'x-forwarded-proto': 'https' }
    // Model both cases reported for a proxy. The relay preserves Fetch Metadata.
    if (req.url.includes('rewrite')) headers.origin = 'http://localhost:3400'
    else delete headers.origin
    return headers
  }
  const relay = createServer((req, res) => {
    const upstream = request({ hostname: '127.0.0.1', port, path: req.url, method: req.method, headers: forwarded(req) },
      incoming => { res.writeHead(incoming.statusCode, incoming.headers); incoming.pipe(res) })
    upstream.on('error', () => res.writeHead(502).end())
    req.pipe(upstream)
  })
  relay.on('upgrade', (req, downstream, head) => {
    const upstream = connect(port, '127.0.0.1', () => {
      const headers = Object.entries(forwarded(req)).map(([key, value]) => key + ': ' + value).join('\r\n')
      upstream.write('GET ' + req.url + ' HTTP/1.1\r\n' + headers + '\r\n\r\n')
      upstream.write(head)
      downstream.pipe(upstream).pipe(downstream)
    })
    for (const socket of [upstream, downstream]) socket.on('error', () => upstream.destroy())
  })
  relay.listen(0, '127.0.0.1')
  await once(relay, 'listening')
  t.after(() => { relay.closeAllConnections(); relay.close() })
  const relayUrl = 'http://127.0.0.1:' + relay.address().port

  for (let attempt = 0; attempt < 40; attempt++) {
    if ((await fetch(relayUrl + gate)).ok) break
    await delay(25)
  }
  const submit = (headers, query = '', input = code) => fetch(relayUrl + gate + query, {
    method: 'POST', headers, body: new URLSearchParams({ code: input }), redirect: 'manual',
  })
  const sameOrigin = previewRequestHeaders(origin, origin)
  const crossOrigin = previewRequestHeaders(origin, 'https://outside.example.com')
  const oldVerifier = await submit({ Origin: origin })
  assert.equal(oldVerifier.status, 403)
  assert.equal(oldVerifier.headers.get('x-unfold-preview-rejection'), 'origin')
  const stripped = await submit(sameOrigin)
  assert.equal(stripped.status, 303)
  assert.match(stripped.headers.get('set-cookie'), /^__Host-unfold-preview=.*; Secure$/)
  assert.equal((await submit(sameOrigin, '?rewrite')).status, 303)
  for (const headers of [crossOrigin, { Origin: origin, 'Sec-Fetch-Site': 'same-site' }]) {
    assert.equal((await submit(headers, '?rewrite')).headers.get('x-unfold-preview-rejection'), 'origin')
  }
  assert.equal((await submit(sameOrigin, '', 'invalid')).headers.get('x-unfold-preview-rejection'), 'access-code')

  function openSocket(headers) {
    return new WebSocket(relayUrl.replace('http:', 'ws:') + '/realtime/v1/websocket?rewrite=true', {
      headers, handshakeTimeout: 2000,
    })
  }
  async function deniedSocket(headers) {
    const socket = openSocket(headers)
    socket.on('error', () => {})
    const [, reply] = await once(socket, 'unexpected-response')
    reply.resume()
    socket.terminate()
    return previewResponseDiagnostic(reply.statusCode, name => reply.headers[name], origin)
  }
  assert.match(await deniedSocket(sameOrigin), /401, UNFOLD gateway, rejection=authorization/)
  const Cookie = stripped.headers.get('set-cookie').split(';', 1)[0]
  assert.match(await deniedSocket({ ...crossOrigin, Cookie }), /403, UNFOLD gateway, rejection=origin/)
  assert.match(await deniedSocket({ Origin: origin, Cookie }), /403, UNFOLD gateway, rejection=origin/)
  const socket = openSocket({ ...sameOrigin, Cookie })
  t.after(() => socket.terminate())
  const [message] = await once(socket, 'message')
  assert.equal(String(message), 'preview-upstream')
})

test('diagnostics omit arbitrary header values and identify recognized relay responses', () => {
  const summary = headers => previewResponseDiagnostic(403, name => headers[name], origin)
  assert.match(summary({ 'x-github-request-id': 'sentinel' }), /403, GitHub relay/)
  assert.match(summary({ location: 'https://github.dev/pf-signin?state=sentinel' }), /403, GitHub relay/)
  assert.match(summary({ 'x-unfold-preview': 'gateway', 'x-unfold-preview-rejection': 'sentinel' }), /^HTTP 403, UNFOLD gateway$/)
  assert.match(summary({ location: 'https://github.dev.outside.example.com/pf-signin?state=sentinel' }), /upstream response/)
})

test('Realtime separates HTTP upgrade, provider rejection, acknowledgement timeout and event delivery', async t => {
  const server = new WebSocket.Server({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  t.after(() => {
    for (const client of server.clients) client.terminate()
    server.close()
  })
  const subscribe = (scenario, timeout = 1000) => {
    const evidence = []
    const subscription = subscribePreview({
      path: 'forwarded', origin, url: 'ws://127.0.0.1:' + server.address().port + '/' + scenario,
      headers: {}, topic: 'realtime:test', accessToken: 'fixture-token',
      changes: [{ table: 'fixture' }], trace: item => evidence.push(item), timeout,
    })
    t.after(subscription.stop)
    return { ...subscription, evidence }
  }
  server.on('connection', (socket, request) => {
    socket.on('message', raw => {
      const join = JSON.parse(raw)
      const send = (event, payload, ref = join.ref) => socket.send(JSON.stringify({ topic: join.topic, event, payload, ref }))
      if (request.url === '/wrong-reference') return send('phx_reply', { status: 'ok' }, 'other')
      if (request.url === '/expired') return send('phx_reply', { status: 'error', response: { reason: 'JWT expired fixture-token' } })
      send('phx_reply', { status: 'ok', response: { postgres_changes: [{ table: 'fixture' }] } })
      if (request.url === '/provider-error') {
        send('system', { status: 'error', message: 'Database filter fixture-token invalid' })
      } else if (request.url === '/delivered') {
        send('postgres_changes', { data: { table: 'fixture' } })
      } else if (request.url === '/disconnected') socket.close(1011, 'fixture-token')
    })
  })
  const expired = subscribe('expired')
  await assert.rejects(expired.ready, { message: 'forwarded Realtime joining — provider rejected expired token' })
  assert.match(expired.evidence.join(' '), /HTTP 101/)
  await assert.rejects(subscribe('wrong-reference', 100).ready, /joining — no subscription acknowledgement/)
  const providerError = subscribe('provider-error')
  await providerError.ready
  await assert.rejects(providerError.event(()=>true,'interest'), { message: 'forwarded Realtime subscribed — provider rejected database filter' })
  const silent = subscribe('no-event', 100)
  await silent.ready
  await assert.rejects(silent.event(()=>true,'interest'), /no matching event after acknowledgement \(0 change frames seen\)/)
  const closed = subscribe('disconnected')
  await closed.ready
  await assert.rejects(closed.event(()=>true,'interest'), { message: 'forwarded Realtime subscribed — socket closed (code 1011)' })
  const delivered = subscribe('delivered')
  await delivered.ready
  await delivered.event(frame=>frame.table==='fixture','interest')
  assert.match(delivered.evidence.join(' '), /interest event received/)
  assert.equal(transportFailure({ cause: { code: 'ECONNRESET', message: 'fixture-token' } }), 'connection closed')
})

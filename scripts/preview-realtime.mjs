import WebSocket from 'next/dist/compiled/ws/index.js'
import { previewResponseDiagnostic } from './preview-forwarding.mjs'

export class PreviewCheckError extends Error {}

export function transportFailure(error) {
  const code = error?.cause?.code ?? error?.code
  if (error?.name === 'TimeoutError' || ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(code)) return 'timeout'
  if (['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'].includes(code)) return 'connection closed'
  if (code === 'ECONNREFUSED') return 'connection refused'
  if (['EAI_AGAIN', 'ENOTFOUND'].includes(code)) return 'DNS resolution failed'
  if (['CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID'].includes(code)) return 'TLS certificate validation failed'
  return 'transport error'
}

function rejection(message) {
  if (typeof message !== 'string') return 'provider rejected subscription'
  if (/expired/i.test(message)) return 'provider rejected expired token'
  if (/filter|schema|table|binding/i.test(message)) return 'provider rejected database filter'
  if (/auth|jwt|token|permission/i.test(message)) return 'provider rejected authorization'
  return 'provider rejected subscription'
}

export function subscribePreview({ path, url, origin, headers, topic, accessToken, changes, trace, timeout = 12000 }) {
  const socket = new WebSocket(url, { headers, handshakeTimeout: timeout })
  const changesSeen = []
  let state = 'upgrading'
  let failure, timer, heartbeat, finishEvent
  let resolveReady, rejectReady
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
  function fail(detail) {
    if (failure) return
    failure = new PreviewCheckError(path + ' Realtime ' + state + ' — ' + detail)
    clearTimeout(timer)
    clearInterval(heartbeat)
    rejectReady(failure)
    finishEvent?.(failure)
    socket.terminate()
  }
  function deadline() {
    clearTimeout(timer)
    timer = setTimeout(() => fail(state === 'upgrading' ? 'no HTTP upgrade response' : 'no subscription acknowledgement'), timeout)
  }
  deadline()
  socket.once('open', () => {
    trace(path + ' WebSocket upgraded (HTTP 101)')
    state = 'joining'
    deadline()
    socket.send(JSON.stringify({ topic, event: 'phx_join', ref: '1', payload: {
      access_token: accessToken, config: { postgres_changes: changes, private: false },
    } }), error => { if (error) fail(transportFailure(error)) })
    heartbeat = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'heartbeat' }))
    }, 15000)
  })
  socket.once('unexpected-response', (_request, response) => {
    const diagnostic = previewResponseDiagnostic(response.statusCode, name => response.headers[name], origin)
    response.resume()
    fail(diagnostic)
  })
  socket.on('error', error => fail(transportFailure(error)))
  socket.once('close', code => { if (state !== 'stopped') fail('socket closed (code ' + code + ')') })
  socket.on('message', raw => {
    let frame
    try { frame = JSON.parse(String(raw)) } catch { return fail('invalid provider frame') }
    if (frame?.topic !== topic) return
    if (frame.event === 'phx_close' || frame.event === 'phx_error') return fail('provider sent ' + frame.event)
    if (frame.event === 'system' && frame.payload?.status === 'error') return fail(rejection(frame.payload.message))
    if (frame.event === 'phx_reply' && frame.ref === '1' && state === 'joining') {
      if (frame.payload?.status !== 'ok') return fail(rejection(frame.payload?.response?.reason))
      const registered = frame.payload.response?.postgres_changes?.length
      if (registered !== changes.length) return fail('provider acknowledged an unexpected number of filters')
      clearTimeout(timer)
      state = 'subscribed'
      trace(path + ' scoped subscription acknowledged (' + registered + ' filters)')
      resolveReady()
    }
    if (frame.event === 'postgres_changes' && frame.payload?.data) {
      changesSeen.push(frame.payload.data)
      finishEvent?.()
    }
  })
  return {
    ready,
    stop() {
      state = 'stopped'
      clearTimeout(timer)
      clearInterval(heartbeat)
      finishEvent?.(new PreviewCheckError(path + ' Realtime comparison ended'))
      socket.terminate()
    },
    event(predicate, label) {
      return new Promise((resolve, reject) => {
        const eventTimer = setTimeout(() => finishEvent(new PreviewCheckError(
          path + ' Realtime ' + label + ' — no matching event after acknowledgement (' + changesSeen.length + ' change frames seen)',
        )), timeout)
        finishEvent = (error) => {
          if (!error && !changesSeen.some(predicate)) return
          clearTimeout(eventTimer)
          finishEvent = undefined
          if (error) reject(error)
          else { trace(path + ' Realtime ' + label + ' event received'); resolve() }
        }
        finishEvent(failure)
      })
    },
  }
}

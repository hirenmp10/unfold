// Mirror browser Fetch Metadata for the verifier's own origin and denial checks.
export function previewRequestHeaders(origin, requestOrigin) {
  return {
    Origin: requestOrigin,
    'Sec-Fetch-Site': requestOrigin === origin ? 'same-origin' : 'cross-site',
  }
}

export function isRelaySignIn(location, origin) {
  if (!location) return false
  try {
    const target = new URL(location, origin)
    return target.origin === 'https://github.dev' && target.pathname === '/pf-signin'
  } catch {
    return false
  }
}

export function previewResponseDiagnostic(status, header, origin) {
  const reason = header('x-unfold-preview-rejection')
  if (header('x-unfold-preview') === 'gateway') {
    const known = ['origin', 'access-code', 'authorization', 'endpoint'].includes(reason)
    return `HTTP ${status}, UNFOLD gateway${known ? ', rejection=' + reason : ''}`
  }
  if (isRelaySignIn(header('location'), origin) || header('x-github-request-id')) {
    return `HTTP ${status}, GitHub relay`
  }
  return `HTTP ${status}, upstream response without UNFOLD gateway marker`
}

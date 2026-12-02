const shell = 'unfold-beta-public-v2'
const offline = '/beta-offline.html'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(shell).then(cache => cache.addAll([offline, '/unfold-192.png'])))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('unfold-beta-public-') && key !== shell).map(key => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (new URL(request.url).pathname === '/unfold-192.png') {
    event.respondWith(caches.open(shell).then(cache => cache.match(request)).then(found => found || fetch(request)))
  } else if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() =>
      caches.open(shell).then(cache => cache.match(offline)).then(found => found || Response.error()),
    ))
  }
})

self.addEventListener('message', event => {
  if (event.data?.type === 'activate-update') event.waitUntil(self.skipWaiting())
})

const pushCopy = {
  message: 'You have a new message.',
  interest: 'Someone sent you interest.',
  match: 'You have a new connection.',
  scenario: 'Your shared scenario is ready to revisit.',
}

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let payload
    try { payload = event.data?.json() } catch { return }
    if (!payload || !Object.hasOwn(pushCopy, payload.kind) || !/^unfold-\d+$/.test(payload.tag)) return
    await self.registration.showNotification('UNFOLD', {
      body: pushCopy[payload.kind], tag: payload.tag, icon: '/unfold-192.png', badge: '/unfold-192.png',
    })
    if (self.navigator.setAppBadge && self.navigator.clearAppBadge) {
      const response = await fetch('/api/beta-unread', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: {'Content-Type': 'application/json'}, body: '{}',
      }).catch(() => null)
      if (!response?.ok) return
      const {unread} = await response.json()
      if (Number.isSafeInteger(unread) && unread >= 0) await (unread ? self.navigator.setAppBadge(unread) : self.navigator.clearAppBadge()).catch(() => {})
    }
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const target = new URL('/notifications', self.location.origin).href
    const windows = await clients.matchAll({type: 'window', includeUncontrolled: true})
    const exact = windows.find(window => window.url === target)
    if (exact) return exact.focus()
    return clients.openWindow(target)
  })())
})

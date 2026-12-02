const shell = 'unfold-beta-public-v1'
const offline = '/beta-offline.html'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(shell).then(cache => cache.addAll([offline, '/unfold-192.png'])))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('unfold-beta-public-') && key !== shell).map(key => caches.delete(key)),
  )))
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

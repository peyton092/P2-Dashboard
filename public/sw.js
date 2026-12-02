// P2 Field Control app-shell service worker.
//
// Scope: same-origin GET requests only. It keeps the app shell and built
// assets available offline. It deliberately does NOT touch Firebase traffic:
// Firestore has its own offline cache and write queue (see src/firebase.js),
// and intercepting or replaying those requests corrupts its sync stream and
// replays writes with expired credentials.

const CACHE_NAME = 'p2-control-v9'
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/icons.svg',
]

self.addEventListener('install', (e) => {
  e.waitUntil(precache())
  self.skipWaiting()
})

// Cache the shell plus the build files index.html points at, so the very
// first visit is enough to reopen the app offline.
async function precache() {
  const cache = await caches.open(CACHE_NAME)
  await cache.addAll(STATIC_ASSETS)
  try {
    const html = await (await fetch('/index.html', { cache: 'no-store' })).text()
    const assets = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) || [])]
    await Promise.all(assets.map((url) => cache.add(url).catch(() => {})))
  } catch {
    // Offline during install: the shell above is still cached.
  }
}

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)

  // Leave everything that is not a same-origin GET to the browser (Firebase,
  // Cloud Functions, CompanyCam photos, uploads, and so on).
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  // HTML navigation: network-first, fall back to the cached shell offline.
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    e.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone))
          }
          return response
        })
        .catch(() => fromCache('/index.html'))
    )
    return
  }

  // Fingerprinted build assets never change: cache-first.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      fromCache(request).then((cached) => cached || fetchAndCache(request))
    )
    return
  }

  // Other static files (icons, manifest): network-first so updates show up,
  // cached copy as the offline fallback.
  e.respondWith(fetchAndCache(request).catch(() => fromCache(request)))
})

// Match by URL only. Script and style requests carry different headers than
// the worker's own precache fetches, and hosts answer with `Vary`, which would
// otherwise make every cached build file miss.
function fromCache(request) {
  return caches.match(request, { ignoreVary: true })
}

function fetchAndCache(request) {
  return fetch(request).then((response) => {
    if (response.ok && response.type === 'basic') {
      const clone = response.clone()
      caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
    }
    return response
  })
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()

  // The page reports files it loaded before this worker took control (lazy
  // screens opened during the first visit) so they are available offline too.
  if (event.data?.type === 'CACHE_URLS' && Array.isArray(event.data.urls)) {
    const urls = event.data.urls.filter((u) => {
      try {
        const url = new URL(u, self.location.origin)
        return url.origin === self.location.origin && url.pathname.startsWith('/assets/')
      } catch {
        return false
      }
    })
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) =>
        Promise.all(urls.map((u) => cache.match(u, { ignoreVary: true }).then((hit) => hit || cache.add(u).catch(() => {}))))
      )
    )
  }
})

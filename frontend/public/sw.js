// EduOS service worker: shows offline.html when a page can't load because
// there's no internet. It stores only that page and what it needs, never
// the app itself, so it can't serve an old version of EduOS.

const CACHE = 'eduos-offline-v1'
const OFFLINE_FILES = ['/offline.html', '/offline.js', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(OFFLINE_FILES)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Opening or reloading a page: the network first, the offline page if
  // that fails.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html', { ignoreSearch: true })),
    )
    return
  }

  // The offline page's own files, when the network can't supply them. The
  // connection check (?ping=…) always goes to the network.
  if (OFFLINE_FILES.includes(url.pathname) && !url.searchParams.has('ping')) {
    event.respondWith(fetch(request).catch(() => caches.match(url.pathname)))
  }
})

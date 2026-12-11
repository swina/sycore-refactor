// Offline: the app shell (html, js, css, icons, fonts, wasm) is precached at install
// (list injected by VitePWA at build time), so SY.CORE opens without a connection
// once it has been loaded. Images and data files are cached the first time they are used.
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching'
import { registerRoute, NavigationRoute } from 'workbox-routing'
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// Any app route (/microfreak, /looper…) → the cached index.html; not /api, not files
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), {
  denylist: [/^\/api\//, /^\/fm1\//, /\/[^/?]+\.[^/?]+$/],
}))

const sameOrigin = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/api/')

registerRoute(
  ({ request, url }) => sameOrigin(url) && request.destination === 'image',
  new CacheFirst({
    cacheName: 'sy-images',
    plugins: [new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 })],
  }),
)

registerRoute(
  ({ request, url }) => sameOrigin(url) && request.method === 'GET' && /\.(json|mid|syx|wasm)$/i.test(url.pathname),
  new StaleWhileRevalidate({ cacheName: 'sy-data' }),
)

registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  }),
)

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', () => self.clients.claim())

self.addEventListener('push', (event) => {
  let data = { title: 'SY.CORE', body: '', icon: '/icons/pwa-192x192.png', badge: '/icons/pwa-192x192.png' }
  try {
    const payload = event.data?.json()
    if (payload) data = { ...data, ...payload }
  } catch {
    data.body = event.data?.text() || ''
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: data.badge,
      tag: data.tag || 'sy-core-push',
      ...(data.image ? { image: data.image } : {}),
      renotify: true,
      vibrate: [200, 100, 200],
      ...(data.actions ? { actions: data.actions } : {}),
      ...(data.data ? { data: data.data } : {}),
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const urlToOpen = event.notification.data?.url || '/'
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const existing = windowClients.find((c) => c.url === urlToOpen && 'focus' in c)
      return existing ? existing.focus() : clients.openWindow(urlToOpen)
    })
  )
})
/* Personal Hub Service Worker — Web Push & Deep-Link to Calendar */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Nhắc lịch — Personal Hub',
    body: 'Bạn có một sự kiện sắp diễn ra.',
    url: '/?tab=calendar',
    tag: 'personal-hub-calendar',
    eventId: null,
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed }
      }
    } catch {
      const text = event.data.text()
      if (text) payload.body = text
    }
  }

  const options = {
    body: payload.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload.tag || 'personal-hub-calendar',
    renotify: true,
    requireInteraction: false,
    vibrate: [150, 80, 150],
    data: {
      url: payload.url || '/?tab=calendar',
      eventId: payload.eventId || null,
    },
  }

  event.waitUntil(self.registration.showNotification(payload.title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl =
    (event.notification.data && event.notification.data.url) || '/?tab=calendar'
  const eventId =
    (event.notification.data && event.notification.data.eventId) || null

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            client.postMessage({ type: 'OPEN_CALENDAR_TAB', eventId })
            return client.focus()
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl)
        }
        return undefined
      }),
  )
})

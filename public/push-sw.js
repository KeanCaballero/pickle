/* PICKLE turn alerts (M7), loaded into the app's service worker via importScripts.
 * A push carries { title, body, url, tag }.
 * - App open on screen: an in-app banner instead of a phone notification, but
 *   only on Chrome/Firefox outside iOS. Apple (every iOS browser, and Safari
 *   on Mac) requires a notification for every push and drops the device if it
 *   doesn't get one; a Home Screen app's user agent doesn't even say "Safari",
 *   so this checks for the browsers that allow it instead.
 * - Tapping a notification opens (or focuses) the board. */
/* eslint-env serviceworker */

const ua = self.navigator.userAgent
const bannerAllowed = /Chrome|Firefox/.test(ua) && !/iPhone|iPad|iPod/.test(ua)

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'PICKLE', body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'PICKLE'
  const url = data.url || '/home'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const visible = windows.filter((c) => c.visibilityState === 'visible')
    if (visible.length && bannerAllowed) {
      for (const c of visible) c.postMessage({ type: 'pickle-alert', title, body: data.body || '', url })
      return
    }
    await self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag,
      renotify: !!data.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url },
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/home', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of windows) {
      if ('focus' in c) {
        await c.focus()
        if ('navigate' in c) await c.navigate(url).catch(() => {})
        return
      }
    }
    await self.clients.openWindow(url)
  })())
})

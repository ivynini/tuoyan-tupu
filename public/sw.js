/* 拖延图谱 Service Worker
 * 只做两件事：让应用可安装、让系统通知点开能回到页面。
 * 不缓存业务数据，避免开发/答辩时看到旧页面。
 */
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', () => {
  /* 全部走网络 */
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of all) {
        if (client.url.startsWith(self.location.origin)) {
          await client.focus()
          return
        }
      }
      await self.clients.openWindow(self.registration.scope)
    })()
  )
})
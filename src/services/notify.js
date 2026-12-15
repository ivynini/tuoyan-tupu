import { fmtClock } from '../utils/time'

/**
 * 系统通知：页面在后台时走系统通知，页面可见时只显示页面内卡片，避免双重打扰。
 */
export async function notifyReminder(title, at) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return
    if (!document.hidden) return

    const body = `${fmtClock(at)} 计划开始`
    const options = {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `tyt-${at}`,
      renotify: false
    }

    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg?.showNotification) {
        await reg.showNotification(`该开始「${title}」了`, options)
        return
      }
    }

    new Notification(`该开始「${title}」了`, options)
  } catch {
    /* 通知失败不影响页面内提醒卡 */
  }
}
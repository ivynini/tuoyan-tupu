/** 与服务端的提醒通道：只传时间点，不传任何业务数据 */
export async function syncReminders(deviceId, items) {
  try {
    await fetch('/api/reminders/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, items })
    })
  } catch {
    /* 服务端没起也不影响本地记录，页面内扫描会兜底 */
  }
}

export function openReminderStream(deviceId, { onReminder, onStatus } = {}) {
  if (typeof EventSource === 'undefined') return null
  const url = `/api/reminders/stream?deviceId=${encodeURIComponent(deviceId)}`
  const es = new EventSource(url)

  es.addEventListener('reminder', (ev) => {
    try {
      onReminder?.(JSON.parse(ev.data))
    } catch {
      /* 忽略坏消息 */
    }
  })
  es.addEventListener('open', () => onStatus?.('open'))
  es.addEventListener('error', () => onStatus?.('error'))

  return es
}

export async function downloadIcs(tasks) {
  const res = await fetch('/api/export/ics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tasks })
  })
  if (!res.ok) throw new Error('导出没有成功')

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'tuoyan-plan.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
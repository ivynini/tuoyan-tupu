function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

async function postForFile(url, body, filename) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error('导出服务没有响应，稍后再试')

  const blob = await res.blob()
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 3000)
}

/** 任务 + 事件全量导出，答辩时可以当原始材料 */
export async function exportJson(tasks, events) {
  await postForFile(
    '/api/export/json',
    { app: 'tuoyan-tupu', exportedAt: Date.now(), tasks, events },
    `tuoyan-data-${stamp()}.json`
  )
}

/** 任务表导出，Excel 直接能开 */
export async function exportCsv(tasks, netByTask) {
  await postForFile(
    '/api/export/csv',
    { tasks, netByTask },
    `tuoyan-tasks-${stamp()}.csv`
  )
}
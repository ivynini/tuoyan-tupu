import { buildCsv } from '../../shared/csv.js'
import { buildIcs } from '../../shared/ics.js'

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/**
 * 全部在浏览器里生成，不经过服务端。
 * 这样纯静态部署（GitHub Pages）也能导出，数据不出本机。
 */
function download(text, filename, type, { bom = false } = {}) {
  const blob = new Blob([bom ? `\uFEFF${text}` : text], { type })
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
  const payload = { app: 'tuoyan-tupu', exportedAt: Date.now(), tasks, events }
  download(
    JSON.stringify(payload, null, 2),
    `tuoyan-data-${stamp()}.json`,
    'application/json;charset=utf-8'
  )
}

/** 任务表导出，Excel 直接能开 */
export async function exportCsv(tasks, netByTask) {
  download(
    buildCsv(tasks, netByTask || {}),
    `tuoyan-tasks-${stamp()}.csv`,
    'text/csv;charset=utf-8',
    { bom: true }
  )
}

/** 计划开始导出成日历文件 */
export async function exportIcs(tasks) {
  download(buildIcs(tasks), 'tuoyan-plan.ics', 'text/calendar;charset=utf-8')
}

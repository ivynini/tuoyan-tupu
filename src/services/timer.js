/**
 * 计时全部由事件推导：start_clicked / resume 开区间，pause / complete 闭区间。
 * 不存“已用时”这类字段，刷新、换标签页都不会算错。
 */
const OPEN = new Set(['start_clicked', 'resume'])
const CLOSE = new Set(['pause', 'complete'])

export function computeTiming(task, events, now = Date.now()) {
  const relevant = (events || [])
    .filter((e) => OPEN.has(e.type) || CLOSE.has(e.type))
    .sort((a, b) => a.ts - b.ts)

  let net = 0
  let openAt = null

  for (const e of relevant) {
    if (OPEN.has(e.type)) {
      if (openAt == null) openAt = e.ts
    } else if (openAt != null) {
      net += Math.max(0, e.ts - openAt)
      openAt = null
    }
  }

  if (openAt != null) net += Math.max(0, now - openAt)

  const total = task?.actualStart ? (task.actualEnd ?? now) - task.actualStart : 0
  return {
    net,
    total,
    paused: Math.max(0, total - net),
    running: openAt != null,
    since: openAt
  }
}

export function fmtClockDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
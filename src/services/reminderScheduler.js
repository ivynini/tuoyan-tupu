import { DAY } from '../utils/time'

export function groupEventsByTask(events) {
  const map = new Map()
  for (const e of events) {
    if (!map.has(e.taskId)) map.set(e.taskId, [])
    map.get(e.taskId).push(e)
  }
  for (const list of map.values()) list.sort((a, b) => a.ts - b.ts)
  return map
}

export function reminderAtOf(task, advanceMin = 0) {
  if (!task?.plannedStart) return null
  return task.plannedStart - advanceMin * 60000
}

/** 这次提醒时间是否已经写过 reminder_sent（避免 SSE 与本地扫描重复弹卡） */
export function hasSentFor(events, at, tolerance = 1500) {
  if (at == null) return false
  return events.some(
    (e) =>
      e.type === 'reminder_sent' &&
      typeof e.payload?.scheduledFor === 'number' &&
      Math.abs(e.payload.scheduledFor - at) < tolerance
  )
}

/**
 * 任务当前的“下次提醒时间”：
 * 有稍后记录就以稍后时写入的 nextRemindAt 为准，否则是 计划开始 - 提前量。
 */
export function nextReminderAt(task, events, advanceMin = 0) {
  const base = reminderAtOf(task, advanceMin)
  if (base == null) return null
  const snoozes = events.filter((e) => e.type === 'snooze_clicked')
  if (!snoozes.length) return base
  const lastSnooze = snoozes[snoozes.length - 1]
  const next = lastSnooze.payload?.nextRemindAt
  return typeof next === 'number' ? next : base
}

function isWaiting(task) {
  return task && task.status === 'planned' && !task.actualStart
}

/** 未来要发给服务端的提醒队列 */
export function computePending(tasks, events, advanceMin, now = Date.now()) {
  const byTask = groupEventsByTask(events)
  const items = []
  for (const task of tasks) {
    if (!isWaiting(task)) continue
    const evs = byTask.get(task.id) || []
    const at = nextReminderAt(task, evs, advanceMin)
    if (at == null) continue
    if (at <= now) continue
    items.push({ taskId: task.id, title: task.title, at })
  }
  return items.sort((a, b) => a.at - b.at)
}

/** 已经到点、但还没有被处理过的提醒（页面重新打开时补发） */
export function computeDue(tasks, events, advanceMin, now = Date.now(), lookbackDays = 7) {
  const byTask = groupEventsByTask(events)
  const items = []
  for (const task of tasks) {
    if (!isWaiting(task)) continue
    const evs = byTask.get(task.id) || []
    const at = nextReminderAt(task, evs, advanceMin)
    if (at == null) continue
    if (at > now) continue
    if (now - at > lookbackDays * DAY) continue
    if (hasSentFor(evs, at)) continue
    items.push({ taskId: task.id, title: task.title, at })
  }
  return items.sort((a, b) => a.at - b.at)
}
import { db } from '../db/schema'

/**
 * 所有用户行为都写进 events 表，指标一律由事件时间戳推导。
 * 事件类型：task_created / reminder_sent / start_clicked / snooze_clicked
 *          / pause / resume / complete / report_viewed
 */
export async function logEvent(taskId, type, payload = {}) {
  return db.events.add({
    taskId,
    type,
    ts: Date.now(),
    payload
  })
}

export async function listEvents(taskId) {
  return db.events.where('taskId').equals(taskId).toArray()
}

export async function allEvents() {
  return db.events.toArray()
}

export async function lastEvent(taskId, type) {
  const rows = await db.events.where('[taskId+type]').equals([taskId, type]).toArray()
  return rows.length ? rows[rows.length - 1] : null
}
import { onMounted, onUnmounted, watch } from 'vue'
import { db } from '../db/schema'
import { listEvents, logEvent } from '../services/events'
import { notifyReminder } from '../services/notify'
import { apiOnline, probeApi } from '../services/apiStatus'
import { openReminderStream, syncReminders } from '../services/reminderApi'
import { computeDue, computePending, hasSentFor } from '../services/reminderScheduler'
import { useReminderStore } from '../stores/reminders'
import { useSettingsStore } from '../stores/settings'
import { useTaskStore } from '../stores/tasks'

/**
 * 提醒桥：把「任务 → 服务端队列 → SSE → 页面内卡片」串起来。
 * 服务端连不上时，本地 30 秒扫描兜底，功能不中断。
 */
export function useReminderBridge() {
  const tasks = useTaskStore()
  const settings = useSettingsStore()
  const reminders = useReminderStore()

  let stream = null
  let scanTimer = null
  let syncTimer = null

  async function allEvents() {
    try {
      return await db.events.toArray()
    } catch {
      return []
    }
  }

  async function syncNow() {
    if (!apiOnline.value || !settings.deviceId) return
    const items = computePending(tasks.items, await allEvents(), settings.advanceMin)
    await syncReminders(settings.deviceId, items)
  }

  function scheduleSync() {
    clearTimeout(syncTimer)
    syncTimer = setTimeout(syncNow, 400)
  }

  /** 页面重新打开时，把「到点但没处理」的提醒补出来 */
  async function scanDue() {
    const due = computeDue(tasks.items, await allEvents(), settings.advanceMin)
    for (const item of due.slice(0, 3)) {
      await logEvent(item.taskId, 'reminder_sent', {
        scheduledFor: item.at,
        channel: 'catchup',
        remindAt: item.at
      })
      reminders.push({ taskId: item.taskId, at: item.at, catchup: true })
      const task = tasks.byId(item.taskId)
      if (task) notifyReminder(task.title, item.at)
    }
  }

  async function onReminder(payload) {
    if (!payload?.taskId || typeof payload.at !== 'number') return
    const task = tasks.byId(payload.taskId)
    if (!task || task.actualStart) return

    const events = await listEvents(payload.taskId)
    if (hasSentFor(events, payload.at)) return

    await logEvent(payload.taskId, 'reminder_sent', {
      scheduledFor: payload.at,
      channel: 'sse',
      remindAt: payload.at
    })
    reminders.push({ taskId: payload.taskId, at: payload.at, catchup: !!payload.catchup })
    notifyReminder(task.title, payload.at)
  }

  const stopWatch = watch(() => tasks.items, scheduleSync, { deep: true })

  onMounted(async () => {
    if (!tasks.ready) await tasks.load()
    await scanDue()
    // 有服务端就接 SSE；纯静态部署没有 /api，退回本地扫描
    if (await probeApi()) {
      stream = openReminderStream(settings.deviceId, {
        onReminder,
        onStatus: (status) => reminders.setStreamStatus(status)
      })
      await syncNow()
    } else {
      reminders.setStreamStatus('local')
    }
    scanTimer = setInterval(() => scanDue(), 30000)
  })

  onUnmounted(() => {
    stream?.close()
    stopWatch()
    clearInterval(scanTimer)
    clearTimeout(syncTimer)
  })

  return { syncNow, scanDue }
}
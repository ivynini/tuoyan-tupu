import { defineStore } from 'pinia'
import { db, STATUS, isOpen } from '../db/schema'
import { logEvent, listEvents } from '../services/events'
import { computeTiming } from '../services/timer'
import { uid } from '../utils/id'

const TASK_DEFAULTS = {
  status: STATUS.PLANNED,
  actualStart: null,
  actualEnd: null,
  completion: 0,
  postponeCount: 0,
  difficulty: 3,
  stress: 3,
  interest: 3,
  energy: 3
}

export const useTaskStore = defineStore('tasks', {
  state: () => ({
    items: [],
    loading: false,
    ready: false,
    error: ''
  }),

  getters: {
    open: (state) => state.items.filter(isOpen),
    running: (state) =>
      state.items.filter((t) => t.status === STATUS.RUNNING || t.status === STATUS.PAUSED),
    done: (state) =>
      state.items.filter((t) => t.status === STATUS.DONE || t.status === STATUS.DROPPED),
    byId: (state) => (id) => state.items.find((t) => t.id === id) || null
  },

  actions: {
    async load() {
      this.loading = true
      this.error = ''
      try {
        const rows = await db.tasks.toArray()
        rows.sort((a, b) => (a.plannedStart ?? Infinity) - (b.plannedStart ?? Infinity))
        this.items = rows
        this.ready = true
      } catch (err) {
        this.error = err?.message || '数据读取失败'
      } finally {
        this.loading = false
      }
    },

    async create(input) {
      const now = Date.now()
      const task = {
        id: uid('t_'),
        ...TASK_DEFAULTS,
        ...input,
        createdAt: now,
        updatedAt: now
      }
      await db.tasks.add(task)
      await logEvent(task.id, 'task_created', {
        title: task.title,
        type: task.type,
        plannedStart: task.plannedStart,
        deadline: task.deadline,
        estimatedMin: task.estimatedMin,
        difficulty: task.difficulty,
        stress: task.stress,
        interest: task.interest,
        energy: task.energy
      })
      await this.load()
      return task
    },

    async patch(id, patch) {
      await db.tasks.update(id, { ...patch, updatedAt: Date.now() })
      await this.load()
    },

    /** 记录实际开始时间：这是「计划 vs 实际」偏差的唯一来源 */
    async start(id, from = 'detail') {
      const task = this.byId(id)
      if (!task || task.actualStart) return task
      const now = Date.now()
      await db.tasks.update(id, {
        status: STATUS.RUNNING,
        actualStart: now,
        updatedAt: now
      })
      await logEvent(id, 'start_clicked', { from, postponeCount: task.postponeCount || 0 })
      await this.load()
      return this.byId(id)
    },

    async pause(id) {
      const task = this.byId(id)
      if (!task || task.status !== STATUS.RUNNING) return
      const events = await listEvents(id)
      const timing = computeTiming(task, events)
      await db.tasks.update(id, { status: STATUS.PAUSED, updatedAt: Date.now() })
      await logEvent(id, 'pause', { elapsedMs: Math.round(timing.net) })
      await this.load()
    },

    async resume(id) {
      const task = this.byId(id)
      if (!task || task.status !== STATUS.PAUSED) return
      await db.tasks.update(id, { status: STATUS.RUNNING, updatedAt: Date.now() })
      await logEvent(id, 'resume', {})
      await this.load()
    },

    /** 稍后开始：必须带原因，顺延只影响下一次提醒，不改编计划开始时间 */
    async snooze(id, reason, snoozeMin, custom = '') {
      const task = this.byId(id)
      if (!task) return null
      const now = Date.now()
      const nextRemindAt = now + snoozeMin * 60000
      const postponeCount = (task.postponeCount || 0) + 1

      await db.tasks.update(id, { postponeCount, updatedAt: now })
      await logEvent(id, 'snooze_clicked', {
        reason,
        nextRemindAt,
        postponeCount,
        ...(custom ? { custom } : {})
      })
      await this.load()
      return { nextRemindAt, postponeCount }
    },

    async finish(id, completion = 100) {
      const task = this.byId(id)
      if (!task) return null
      const events = await listEvents(id)
      const timing = computeTiming(task, events)
      const now = Date.now()
      const patch = {
        status: STATUS.DONE,
        actualEnd: now,
        completion,
        updatedAt: now
      }
      if (!task.actualStart) patch.actualStart = now
      await db.tasks.update(id, patch)
      await logEvent(id, 'complete', {
        completion,
        netMs: Math.round(timing.net),
        totalMs: Math.round(timing.total)
      })
      await this.load()
      return this.byId(id)
    },

    async drop(id) {
      await db.tasks.update(id, { status: STATUS.DROPPED, updatedAt: Date.now() })
      await logEvent(id, 'dropped', {})
      await this.load()
    },

    /** 搁置 / 部分完成的任务重新拿回来：开始过的回到暂停，没开始的回到待开始 */
    async reactivate(id) {
      const task = this.byId(id)
      if (!task) return null
      const now = Date.now()
      const status = task.actualStart ? STATUS.PAUSED : STATUS.PLANNED
      await db.tasks.update(id, { status, updatedAt: now })
      await logEvent(id, 'reactivated', { from: task.status, to: status })
      await this.load()
      return this.byId(id)
    },

    /** 不用计时也能标记完成：补一条 100% 的完成记录，实际开始时间保持原样 */
    async markDone(id) {
      const task = this.byId(id)
      if (!task) return null
      const now = Date.now()
      const events = await listEvents(id)
      const timing = computeTiming(task, events)
      await db.tasks.update(id, {
        status: STATUS.DONE,
        completion: 100,
        actualEnd: task.actualEnd || now,
        updatedAt: now
      })
      await logEvent(id, 'complete', {
        completion: 100,
        netMs: Math.round(timing.net),
        totalMs: Math.round(timing.total),
        manual: true
      })
      await this.load()
      return this.byId(id)
    },

    async remove(id) {
      await db.tasks.delete(id)
      await db.events.where('taskId').equals(id).delete()
      await this.load()
    }
  }
})
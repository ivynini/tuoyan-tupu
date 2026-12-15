import { defineStore } from 'pinia'

/**
 * 页面内提醒卡的队列。同一时刻只展示一条，处理完自动出下一条。
 * collapsed 时收成一个悬浮小条，避免挡住页面。
 */
export const useReminderStore = defineStore('reminders', {
  state: () => ({
    queue: [],
    collapsed: false,
    streamStatus: 'idle'
  }),

  getters: {
    current: (state) => state.queue[0] || null,
    pendingCount: (state) => state.queue.length
  },

  actions: {
    push(item) {
      if (!item?.taskId || typeof item.at !== 'number') return
      const exists = this.queue.some((q) => q.taskId === item.taskId && q.at === item.at)
      if (exists) return
      this.queue.push({ catchup: false, preview: false, ...item })
      this.collapsed = false
    },

    shift() {
      this.queue.shift()
    },

    collapse() {
      this.collapsed = true
    },

    expand() {
      this.collapsed = false
    },

    clear() {
      this.queue = []
      this.collapsed = false
    },

    setStreamStatus(status) {
      this.streamStatus = status
    }
  }
})
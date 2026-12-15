import { defineStore } from 'pinia'
import { pickWarning } from '../services/procrastinationWarnings'

/**
 * 「拖延提醒」弹窗的状态。确认顺延后调用 warn(taskId, title) 弹一条。
 */
export const useWarnStore = defineStore('warn', {
  state: () => ({
    visible: false,
    taskId: null,
    taskTitle: '',
    text: ''
  }),

  actions: {
    warn(taskId, taskTitle) {
      this.taskId = taskId || null
      this.taskTitle = taskTitle || ''
      this.text = pickWarning()
      this.visible = true
    },

    close() {
      this.visible = false
      this.taskId = null
      this.taskTitle = ''
      this.text = ''
    }
  }
})
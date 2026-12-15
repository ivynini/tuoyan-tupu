import Dexie from 'dexie'

export const db = new Dexie('tuoyan-tupu')

/**
 * tasks  任务当前状态（快照），不存“拖延时长”等派生值
 * events 唯一事实来源：所有时间指标由事件时间戳推导
 */
db.version(1).stores({
  tasks: 'id, status, type, plannedStart, deadline, actualStart, createdAt',
  events: '++id, taskId, type, ts, [taskId+type]'
})

// 自选壁纸（本地上传）：只存图片本身，用于设置页预览和当页面背景
db.version(2).stores({
  wallpapers: '++id, name, createdAt'
})

export const STATUS = Object.freeze({
  PLANNED: 'planned',
  RUNNING: 'running',
  PAUSED: 'paused',
  DONE: 'done',
  DROPPED: 'dropped'
})

export const OPEN_STATUSES = [STATUS.PLANNED, STATUS.RUNNING, STATUS.PAUSED]

export function isOpen(task) {
  return OPEN_STATUSES.includes(task.status)
}

/** 只有「收工时选了 100%」才算真正完成；其余（含搁置、部分完成）都留在未完成里 */
export function isFinished(task) {
  return task.status === STATUS.DONE && (task.completion ?? 0) === 100
}
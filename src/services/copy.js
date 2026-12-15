/**
 * 界面文案集中在这里：语气中性、不评判，避免“失败 / 懒惰 / 惩罚 / 偷懒”一类词。
 */

export const TASK_TYPES = [
  { value: 'homework', label: '作业', color: '#5b6cff', soft: '#eef0ff' },
  { value: 'review', label: '复习', color: '#2fa37b', soft: '#e8f7f1' },
  { value: 'group', label: '小组任务', color: '#8b5cf6', soft: '#f2ecfe' }
]

export const TYPE_MAP = Object.fromEntries(TASK_TYPES.map((t) => [t.value, t]))

export const STATUS_META = {
  planned: { label: '待开始', tone: 'muted' },
  running: { label: '进行中', tone: 'primary' },
  paused: { label: '已暂停', tone: 'accent' },
  done: { label: '已完成', tone: 'ok' },
  dropped: { label: '已搁置', tone: 'muted' }
}

export const RATINGS = [
  { key: 'difficulty', label: '难度', low: '轻松', high: '很难' },
  { key: 'stress', label: '压力', low: '没压力', high: '压力大' },
  { key: 'interest', label: '兴趣', low: '没兴趣', high: '很想做' },
  { key: 'energy', label: '精力', low: '没力气', high: '状态好' }
]

export const GREETINGS = {
  morning: '早上好',
  noon: '中午好',
  afternoon: '下午好',
  evening: '晚上好'
}

export function greeting(now = new Date()) {
  const h = now.getHours()
  if (h < 6) return '夜深了'
  if (h < 11) return GREETINGS.morning
  if (h < 14) return GREETINGS.noon
  if (h < 18) return GREETINGS.afternoon
  return GREETINGS.evening
}

/** 兜底自检：把这些词从界面文案里挡掉 */
export const FORBIDDEN_WORDS = ['失败', '懒惰', '惩罚', '偷懒', '废物']

/**
 * 9 个延期原因：id 稳定不变（报告里按 id 聚合），label 用于卡片，full 用于报告图例。
 */
export const DEFER_REASONS = [
  { id: 'r1', label: '不知道从哪开始', full: '任务太难，不知道怎么开始' },
  { id: 'r2', label: '任务没拆分', full: '任务太大，没有拆分' },
  { id: 'r3', label: '时间估不准', full: '时间估计不准' },
  { id: 'r4', label: '被手机吸引', full: '容易被娱乐内容吸引' },
  { id: 'r5', label: '精力不足', full: '当前精力不足' },
  { id: 'r6', label: '怕做不好', full: '害怕结果不理想' },
  { id: 'r7', label: '觉得还早', full: '觉得离截止还早' },
  { id: 'r8', label: '任务太多', full: '任务太多，不知道先做哪件' },
  { id: 'r9', label: '在等别人', full: '在等别人或依赖他人' },
  { id: 'r10', label: '其他（自己写）', full: '其他原因，自己写一句' }
]

export const REASON_MAP = Object.fromEntries(DEFER_REASONS.map((r) => [r.id, r]))
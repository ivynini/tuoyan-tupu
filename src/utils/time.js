export const MINUTE = 60 * 1000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

const pad = (n) => String(n).padStart(2, '0')

export function startOfDay(ts = Date.now()) {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function addDays(ts, days) {
  return ts + days * DAY
}

export function isToday(ts, now = Date.now()) {
  if (ts == null) return false
  return startOfDay(ts) === startOfDay(now)
}

export function fmtClock(ts) {
  if (ts == null) return '--:--'
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fmtDayLabel(ts, now = Date.now()) {
  if (ts == null) return '未设置'
  const diff = Math.round((startOfDay(ts) - startOfDay(now)) / DAY)
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === 2) return '后天'
  if (diff === -1) return '昨天'
  const d = new Date(ts)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  const base = `${d.getMonth() + 1}月${d.getDate()}日`
  return sameYear ? base : `${d.getFullYear()}年${base}`
}

export function fmtSmart(ts, now = Date.now()) {
  if (ts == null) return '未设置'
  return `${fmtDayLabel(ts, now)} ${fmtClock(ts)}`
}

export function fmtDate(ts) {
  if (ts == null) return '未设置'
  const d = new Date(ts)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

export function fmtDuration(min) {
  if (min == null || Number.isNaN(min)) return '--'
  const total = Math.max(0, Math.round(min))
  if (total < 60) return `${total} 分钟`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`
}

export function fmtRelative(ts, now = Date.now()) {
  if (ts == null) return ''
  const diff = now - ts
  if (diff < MINUTE) return '刚刚'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} 分钟前`
  if (diff < DAY) return `${Math.floor(diff / HOUR)} 小时前`
  if (diff < 2 * DAY) return '昨天'
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} 天前`
  return fmtDate(ts)
}

/** 把“距今多久”描述成一句中性的话：还剩 2 天 3 小时 / 已过 1 小时 */
export function fmtCountdown(targetTs, now = Date.now()) {
  if (targetTs == null) return '未设置时间'
  const diff = targetTs - now
  const abs = Math.abs(diff)
  const days = Math.floor(abs / DAY)
  const hours = Math.floor((abs % DAY) / HOUR)
  const mins = Math.floor((abs % HOUR) / MINUTE)
  let text = ''
  if (days > 0) text = `${days} 天 ${hours} 小时`
  else if (hours > 0) text = `${hours} 小时 ${mins} 分`
  else text = `${Math.max(1, mins)} 分钟`
  return diff >= 0 ? `还剩 ${text}` : `已过 ${text}`
}

export function minutesBetween(a, b) {
  if (a == null || b == null) return null
  return (b - a) / MINUTE
}

/** datetime-local 控件 <-> 时间戳 */
export function toInputValue(ts) {
  if (ts == null) return ''
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromInputValue(value) {
  if (!value) return null
  const ts = new Date(value).getTime()
  return Number.isNaN(ts) ? null : ts
}

/** 取下一个整点或半点，作为默认“计划开始” */
export function nextSlot(now = Date.now(), stepMin = 30) {
  const step = stepMin * MINUTE
  return Math.ceil((now + 5 * MINUTE) / step) * step
}
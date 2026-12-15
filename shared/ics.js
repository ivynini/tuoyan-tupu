/** .ics 生成：浏览器和 Node 共用同一份 */

const PROD_ID = '-//tuoyan-tupu//拖延图谱//CN'

function escapeText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/** 20261127T120000Z */
function toUtcStamp(ts) {
  return new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function fold(line) {
  // iCalendar 单行建议不超过 75 字节，中文按 UTF-8 计
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 74) return line
  const chunks = []
  let current = ''
  for (const ch of line) {
    if (encoder.encode(current + ch).length > 70) {
      chunks.push(current)
      current = ch
    } else {
      current += ch
    }
  }
  if (current) chunks.push(current)
  return chunks.join('\r\n ')
}

export function buildIcs(tasks, now = Date.now()) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${PROD_ID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:拖延图谱 · 计划开始'
  ]

  for (const task of Array.isArray(tasks) ? tasks : []) {
    const start = Number(task?.plannedStart)
    if (!Number.isFinite(start)) continue
    const estimated = Math.max(5, Number(task?.estimatedMin) || 30)
    const end = start + estimated * 60000
    const title = String(task?.title || '任务')

    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${String(task.id || Math.random().toString(36).slice(2))}@tuoyan-tupu`)
    lines.push(`DTSTAMP:${toUtcStamp(now)}`)
    lines.push(`DTSTART:${toUtcStamp(start)}`)
    lines.push(`DTEND:${toUtcStamp(end)}`)
    lines.push(fold(`SUMMARY:${escapeText('开始：' + title)}`))
    lines.push(
      fold(
        `DESCRIPTION:${escapeText(
          `计划开始 ${new Date(start).toLocaleString('zh-CN', { hour12: false })}，预计 ${estimated} 分钟`
        )}`
      )
    )
    lines.push('BEGIN:VALARM')
    lines.push('TRIGGER:-PT5M')
    lines.push('ACTION:DISPLAY')
    lines.push(fold(`DESCRIPTION:${escapeText(title)}`))
    lines.push('END:VALARM')
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

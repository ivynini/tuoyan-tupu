/** CSV 生成：浏览器和 Node 共用同一份，导出的文件一模一样 */

const STATUS_LABEL = {
  planned: '待开始',
  running: '进行中',
  paused: '已暂停',
  done: '已完成',
  dropped: '已搁置'
}

const TYPE_LABEL = {
  homework: '作业',
  review: '复习',
  group: '小组任务'
}

function fmt(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function cell(value) {
  const s = value == null ? '' : String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const HEADERS = [
  '任务ID',
  '标题',
  '类型',
  '状态',
  '计划开始',
  '实际开始',
  '开始偏差(分钟)',
  '预计用时(分钟)',
  '实际净用时(分钟)',
  '完成度(%)',
  '难度(1-5)',
  '压力(1-5)',
  '兴趣(1-5)',
  '精力(1-5)',
  '延期次数',
  '创建时间',
  '完成时间'
]

export function buildCsv(tasks, actualNetByTask = {}) {
  const lines = [HEADERS.map(cell).join(',')]

  for (const t of tasks) {
    const delay =
      t.actualStart && t.plannedStart ? Math.round((t.actualStart - t.plannedStart) / 60000) : ''
    const net = actualNetByTask[t.id]
    lines.push(
      [
        t.id,
        t.title,
        TYPE_LABEL[t.type] || t.type,
        STATUS_LABEL[t.status] || t.status,
        fmt(t.plannedStart),
        fmt(t.actualStart),
        delay,
        t.estimatedMin ?? '',
        net == null ? '' : Math.round(net / 60000),
        t.completion ?? 0,
        t.difficulty ?? '',
        t.stress ?? '',
        t.interest ?? '',
        t.energy ?? '',
        t.postponeCount ?? 0,
        fmt(t.createdAt),
        fmt(t.actualEnd)
      ]
        .map(cell)
        .join(',')
    )
  }

  return lines.join('\r\n')
}

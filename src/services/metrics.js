import { DEFER_REASONS, TASK_TYPES, TYPE_MAP } from './copy'
import { computeTiming } from './timer'
import { groupEventsByTask } from './reminderScheduler'
import { DAY, MINUTE } from '../utils/time'

const RANGE_DAYS = { '7d': 7, '30d': 30, all: null }
const RESPONSE_WINDOW = 30 * MINUTE

export function percentile(sorted, p) {
  if (!sorted?.length) return null
  if (sorted.length === 1) return sorted[0]
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

export function filterByRange(tasks, range = '30d', now = Date.now()) {
  const days = RANGE_DAYS[range]
  if (!days) return tasks.slice()
  const from = now - days * DAY
  return tasks.filter((t) => (t.plannedStart ?? t.createdAt ?? 0) >= from)
}

export function histogram(values, binCount = 7) {
  if (!values.length) return { bins: [], min: 0, max: 0 }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const step = span / binCount
  const bins = Array.from({ length: binCount }, (_, i) => ({
    from: min + i * step,
    to: min + (i + 1) * step,
    count: 0
  }))
  for (const v of values) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - min) / step)))
    bins[idx].count += 1
  }
  return { bins, min, max }
}

export function boxStats(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return [
    sorted[0],
    percentile(sorted, 0.25),
    percentile(sorted, 0.5),
    percentile(sorted, 0.75),
    sorted[sorted.length - 1]
  ]
}

/** 把“晚了多少”说成人话 */
export function describeDelay(minutes) {
  if (minutes == null) return '—'
  const abs = Math.abs(Math.round(minutes))
  if (abs < 1) return '准时'
  return minutes > 0 ? `晚 ${abs} 分钟` : `早 ${abs} 分钟`
}

function buildTrend(started, range, now) {
  const days = RANGE_DAYS[range]
  const bucketCount = range === '7d' ? 7 : 6
  let from = days ? now - days * DAY : now - 30 * DAY

  if (!days && started.length) {
    const earliest = Math.min(...started.map((t) => t.plannedStart))
    from = Math.min(from, earliest)
  }

  const span = Math.max(now - from, 1)
  const size = span / bucketCount
  const buckets = Array.from({ length: bucketCount }, (_, i) => ({
    start: from + i * size,
    end: from + (i + 1) * size,
    started: 0,
    onTime: 0
  }))

  for (const task of started) {
    const raw = Math.floor((task.plannedStart - from) / size)
    const idx = Math.min(bucketCount - 1, Math.max(0, raw))
    buckets[idx].started += 1
    if (task.actualStart <= task.plannedStart) buckets[idx].onTime += 1
  }

  return buckets.map((b) => {
    const d = new Date(b.start)
    return {
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      started: b.started,
      rate: b.started ? Math.round((b.onTime / b.started) * 100) : null
    }
  })
}

export function buildReport({ tasks, events, range = '30d', now = Date.now() }) {
  const inRange = filterByRange(tasks, range, now)
  const ids = new Set(inRange.map((t) => t.id))
  const evs = events.filter((e) => ids.has(e.taskId))
  const byTask = groupEventsByTask(evs)

  const started = inRange.filter((t) => t.actualStart && t.plannedStart)
  const completed = inRange.filter(
    (t) => t.actualEnd && t.actualStart && (t.completion ?? 0) === 100
  )
  const unstarted = inRange.filter(
    (t) => !t.actualStart && t.status !== 'dropped' && (t.plannedStart ?? 0) <= now
  )

  // ---- 1 按时启动率 ----
  const onTime = started.filter((t) => t.actualStart <= t.plannedStart)
  const startupValue = started.length ? onTime.length / started.length : null
  const startupNeed = Math.max(0, 3 - started.length)

  // ---- 2 拖延时长 P50 / P90 ----
  const delayValues = started
    .map((t) => (t.actualStart - t.plannedStart) / MINUTE)
    .sort((a, b) => a - b)
  const p50 = percentile(delayValues, 0.5)
  const p90 = percentile(delayValues, 0.9)

  // ---- 3 估时偏差率 ----
  const estimateRows = completed
    .filter((t) => t.estimatedMin > 0)
    .map((t) => {
      const timing = computeTiming(t, byTask.get(t.id) || [], now)
      const actualMin = timing.net / MINUTE
      return {
        id: t.id,
        title: t.title,
        estimated: t.estimatedMin,
        actual: Math.round(actualMin),
        rate: actualMin / t.estimatedMin - 1
      }
    })
  const rates = estimateRows.map((r) => r.rate).sort((a, b) => a - b)
  const estimateMean = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null
  const estimateMedian = percentile(rates, 0.5)
  const estimateNeed = Math.max(0, 2 - estimateRows.length)

  // ---- 4 延期次数与原因分布 ----
  const snoozes = evs.filter((e) => e.type === 'snooze_clicked')
  const reasonCounts = new Map()
  for (const e of snoozes) {
    const id = e.payload?.reason || 'unknown'
    reasonCounts.set(id, (reasonCounts.get(id) || 0) + 1)
  }
  const byReason = DEFER_REASONS.map((r) => ({
    ...r,
    count: reasonCounts.get(r.id) || 0
  }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count)

  const typeMatrix = TASK_TYPES.map((type) => {
    const rows = DEFER_REASONS.map((reason) => {
      const count = snoozes.filter((e) => {
        const task = inRange.find((t) => t.id === e.taskId)
        return task?.type === type.value && e.payload?.reason === reason.id
      }).length
      return { reason, count }
    })
    const total = rows.reduce((sum, r) => sum + r.count, 0)
    return { type, rows, total }
  }).filter((t) => t.total > 0)

  const snoozedTaskIds = new Set(snoozes.map((e) => e.taskId))
  const reasonsNeed = snoozes.length ? 0 : 1

  // 「其他（自己写）」的具体内容，去重后按最近一次排在前
  const customReasons = [
    ...new Set(
      snoozes
        .filter((e) => e.payload?.reason === 'r10')
        .map((e) => String(e.payload?.custom || '').trim())
        .filter(Boolean)
        .reverse()
    )
  ]

  // ---- 5 高拖延情境 ----
  const groupMap = new Map()
  for (const task of started) {
    const key = `${task.difficulty}|${task.stress}|${task.type}`
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        difficulty: task.difficulty,
        stress: task.stress,
        type: task.type,
        delays: []
      })
    }
    groupMap.get(key).delays.push((task.actualStart - task.plannedStart) / MINUTE)
  }

  const groups = [...groupMap.values()].map((g) => ({
    ...g,
    n: g.delays.length,
    avg: g.delays.reduce((a, b) => a + b, 0) / g.delays.length
  }))

  const eligible = groups.filter((g) => g.n >= 3).sort((a, b) => b.avg - a.avg)
  const top3 = eligible.slice(0, 3)

  const cellsByType = {}
  for (const type of TASK_TYPES) {
    cellsByType[type.value] = groups
      .filter((g) => g.type === type.value && g.n >= 3)
      .map((g) => ({ d: g.difficulty, s: g.stress, avg: g.avg, n: g.n }))
  }

  const maxGroupN = groups.reduce((max, g) => Math.max(max, g.n), 0)
  const situationsNeed = eligible.length ? 0 : Math.max(1, 3 - maxGroupN)

  // ---- 6 提醒响应率 ----
  // 只统计页面在线时推送的提醒；补发是页面重新打开时补的，不能算“提醒把人叫起来”
  const reminders = evs.filter(
    (e) => e.type === 'reminder_sent' && (e.payload?.channel === 'sse' || e.payload?.channel === 'inapp')
  )
  const remindedTaskIds = new Set(reminders.map((e) => e.taskId))

  let responded = 0
  for (const taskId of remindedTaskIds) {
    const task = inRange.find((t) => t.id === taskId)
    if (!task?.actualStart) continue
    const times = reminders.filter((e) => e.taskId === taskId).map((e) => e.ts)
    const hit = times.some(
      (ts) => task.actualStart >= ts && task.actualStart - ts <= RESPONSE_WINDOW
    )
    if (hit) responded += 1
  }

  const responseRate = remindedTaskIds.size ? responded / remindedTaskIds.size : null
  const respondedCompleted = [...remindedTaskIds].filter((id) => {
    const t = inRange.find((x) => x.id === id)
    return t?.status === 'done' && (t?.completion ?? 0) === 100
  }).length

  return {
    range,
    now,
    taskCount: inRange.length,
    eventCount: evs.length,
    startedCount: started.length,
    completedCount: completed.length,
    unstartedCount: unstarted.length,

    startup: {
      value: startupValue,
      onTime: onTime.length,
      total: started.length,
      need: startupNeed,
      locked: started.length < 3,
      trend: buildTrend(started, range, now)
    },

    duration: {
      p50,
      p90,
      count: delayValues.length,
      min: delayValues[0] ?? null,
      max: delayValues[delayValues.length - 1] ?? null,
      histogram: histogram(delayValues, 7),
      box: boxStats(delayValues),
      need: startupNeed,
      locked: delayValues.length < 3
    },

    estimate: {
      mean: estimateMean,
      median: estimateMedian,
      count: estimateRows.length,
      points: estimateRows.map((r) => [r.estimated, r.actual]),
      need: estimateNeed,
      locked: estimateRows.length < 2
    },

    reasons: {
      total: snoozes.length,
      byReason,
      byType: typeMatrix,
      custom: customReasons,
      tasksWithSnooze: snoozedTaskIds.size,
      avgPerTask: inRange.length ? snoozes.length / inRange.length : 0,
      need: reasonsNeed,
      locked: snoozes.length === 0
    },

    situations: {
      groups,
      top3,
      need: situationsNeed,
      locked: eligible.length === 0,
      cellsByType,
      maxN: maxGroupN
    },

    response: {
      rate: responseRate,
      reminded: remindedTaskIds.size,
      responded,
      completed: respondedCompleted,
      need: remindedTaskIds.size ? 0 : 1,
      locked: remindedTaskIds.size === 0,
      stages: [
        { name: '收到提醒', value: remindedTaskIds.size },
        { name: '30 分钟内开始', value: responded },
        { name: '完成', value: respondedCompleted }
      ]
    }
  }
}

/** 基于指标生成 3–4 条可执行建议（纯规则，不做“诊断”） */
export function buildInsights(report) {
  const out = []
  const { startup, duration, estimate, situations, reasons, response } = report

  if (!startup.locked) {
    const pct = Math.round(startup.value * 100)
    if (pct >= 60) {
      out.push(`按时启动率 ${pct}%，现在的节奏是稳的，继续保持就好。`)
    } else {
      out.push(
        `按时启动率 ${pct}%。把「计划开始」往后放 15–30 分钟，比逼自己准点更容易坚持。`
      )
    }
  }

  if (!duration.locked && duration.p50 != null) {
    if (duration.p50 > 10) {
      out.push(
        `开始时间的中位数比计划晚 ${Math.round(duration.p50)} 分钟，90 分位是 ${Math.round(duration.p90)} 分钟——长尾由少数几次撑起来，不用当成常态。`
      )
    } else {
      out.push('大多数任务都在计划时间附近启动，你的计划写得比较贴地。')
    }
  }

  if (!estimate.locked && estimate.mean != null && Math.abs(estimate.mean) > 0.1) {
    const pct = Math.abs(Math.round(estimate.mean * 100))
    if (estimate.mean > 0) {
      out.push(
        `实际用时平均比预计多 ${pct}%，下次估时先在原来的数字上乘 ${(1 + estimate.mean).toFixed(1)}。`
      )
    } else {
      out.push(`你估得偏保守，实际平均比预计少 ${pct}%，可以适当压缩预计时长。`)
    }
  }

  if (!situations.locked && situations.top3.length) {
    const g = situations.top3[0]
    const typeLabel = TYPE_MAP[g.type]?.label || g.type
    out.push(
      `「难度 ${g.difficulty} · 压力 ${g.stress} · ${typeLabel}」最容易晚开始（平均 ${Math.round(g.avg)} 分钟），可以先拆到 20 分钟内能动手的一步。`
    )
  }

  if (!reasons.locked && reasons.byReason.length) {
    const top = reasons.byReason[0]
    const share = Math.round((top.count / reasons.total) * 100)
    out.push(
      `最常出现的理由是「${top.label}」，占 ${share}%。下次它一出现，先做一个 2 分钟版本。`
    )
  }

  if (!response.locked && response.rate != null && response.rate < 0.5) {
    out.push(
      `提醒后 30 分钟内开始的只有 ${Math.round(response.rate * 100)}%，试试把提醒提前 10 分钟，避开你正忙的时段。`
    )
  }

  return out.slice(0, 4)
}
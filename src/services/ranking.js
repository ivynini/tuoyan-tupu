import { DAY, fmtDuration } from '../utils/time'

/**
 * 不同任务类型历史上平均“晚多久开始”（分钟）。
 * 用来给“今天最该启动”排序提供个人化依据。
 */
export function typeDelayProfile(tasks) {
  const buckets = new Map()
  for (const t of tasks) {
    if (!t.actualStart || !t.plannedStart) continue
    const delayMin = (t.actualStart - t.plannedStart) / 60000
    const list = buckets.get(t.type) || []
    list.push(delayMin)
    buckets.set(t.type, list)
  }
  const avg = new Map()
  for (const [type, list] of buckets) {
    avg.set(type, list.reduce((a, b) => a + b, 0) / list.length)
  }
  return avg
}

/**
 * 今日排序：临近截止、已过计划开始、难度高、同类任务历史拖延久的排前面。
 * 每条返回 1-2 条“为什么推它”的理由，交给界面直接展示。
 */
export function rankToday(tasks, now = Date.now(), limit = 3) {
  const profile = typeDelayProfile(tasks)
  const open = tasks.filter(
    (t) => t.status === 'planned' || t.status === 'running' || t.status === 'paused'
  )

  const scored = open.map((task) => {
    let score = 0
    const reasons = []

    if (task.plannedStart && task.plannedStart < now) {
      score += 5
      reasons.push('已经过了计划开始时间')
    }

    if (task.deadline) {
      const daysLeft = (task.deadline - now) / DAY
      if (daysLeft < 0) {
        score += 6
        reasons.push('已经过了截止时间')
      } else if (daysLeft < 1) {
        score += 4
        reasons.push('今天截止')
      } else if (daysLeft < 3) {
        score += 2.5
        reasons.push(`还有 ${Math.ceil(daysLeft)} 天截止`)
      } else if (daysLeft < 7) {
        score += 1
        reasons.push(`还有 ${Math.ceil(daysLeft)} 天截止`)
      }
    }

    score += (task.difficulty - 1) * 0.4
    if (task.difficulty >= 4 && reasons.length < 2) {
      reasons.push(`难度 ${task.difficulty}/5`)
    }

    const avgDelay = profile.get(task.type)
    if (avgDelay && avgDelay > 30) {
      score += Math.min(avgDelay / 60, 3)
      if (reasons.length < 2) {
        reasons.push(`这类任务你平均晚 ${fmtDuration(Math.round(avgDelay))}开始`)
      }
    }

    if (task.status === 'running') score += 0.5

    return { task, score, reasons: reasons.slice(0, 2) }
  })

  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
}
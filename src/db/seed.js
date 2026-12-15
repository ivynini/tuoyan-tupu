import { db } from './schema'
import { uid } from '../utils/id'
import { DAY, HOUR, MINUTE, startOfDay } from '../utils/time'

/** 固定种子，保证每次载入的演示数据一致（截图、答辩可复现） */
function mulberry32(seed) {
  let a = seed
  return function random() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const REASONS_BY_TYPE = {
  homework: ['r1', 'r2', 'r6', 'r7'],
  review: ['r4', 'r5', 'r7', 'r3'],
  group: ['r8', 'r9', 'r3', 'r2']
}

/**
 * 演示数据：约 50 个任务、覆盖近 30 天。
 * 刻意让「难度/压力越高，开始得越晚」，这样热力图和 Top3 有东西可看。
 */
export async function seedDemoData({ now = Date.now() } = {}) {
  const rand = mulberry32(20261127)
  const tasks = []
  const events = []

  let dayCursor = 2
  const nextDaysAgo = () => {
    const value = dayCursor
    dayCursor += 1
    if (dayCursor > 27) dayCursor = 2
    return value
  }

  const combos = [
    [5, 5],
    [4, 4],
    [3, 3],
    [2, 2],
    [1, 1]
  ]

  let seq = 0

  for (const type of ['homework', 'review', 'group']) {
    for (const [difficulty, stress] of combos) {
      for (let k = 0; k < 3; k += 1) {
        seq += 1
        const daysAgo = nextDaysAgo()
        const plannedStart = startOfDay(now - daysAgo * DAY) + (19 + (k % 3)) * HOUR
        const estimatedMin = [30, 45, 60, 90][(daysAgo + k) % 4]
        const jitter = Math.round(rand() * 30 - 15)
        const delayMin = Math.round(
          (difficulty - 3) * 26 + (stress - 3) * 12 + (type === 'homework' ? 12 : 0) + jitter
        )

        const snoozeCount =
          delayMin > 25 ? Math.max(0, Math.min(2, Math.floor((delayMin - 10) / 20))) : 0

        const actualStart = plannedStart + delayMin * MINUTE
        const workNet = Math.round(estimatedMin * (0.85 + (daysAgo % 5) * 0.15))
        const pauseMin = daysAgo % 4 === 0 ? 10 : 0
        const actualEnd = actualStart + (workNet + pauseMin) * MINUTE
        const id = uid('t_')

        const task = {
          id,
          title: TITLES[type][seq % TITLES[type].length],
          type,
          plannedStart,
          deadline: plannedStart + 2 * DAY,
          estimatedMin,
          difficulty,
          stress,
          interest: 1 + ((seq * 2) % 5),
          energy: 1 + ((seq * 3) % 5),
          actualStart,
          actualEnd,
          status: 'done',
          completion: 100,
          postponeCount: snoozeCount,
          createdAt: plannedStart - DAY,
          updatedAt: actualEnd
        }
        tasks.push(task)

        // 和 store.create 写的事件保持同一套字段
        events.push({
          taskId: id,
          type: 'task_created',
          ts: plannedStart - DAY,
          payload: {
            title: task.title,
            type,
            plannedStart,
            deadline: task.deadline,
            estimatedMin,
            difficulty,
            stress,
            interest: task.interest,
            energy: task.energy
          }
        })

        events.push({
          taskId: id,
          type: 'reminder_sent',
          ts: plannedStart,
          payload: { scheduledFor: plannedStart, channel: 'sse', remindAt: plannedStart }
        })

        const doneBeforeStart = new Set()
        for (let s = 0; s < snoozeCount; s += 1) {
          const reasonPool = REASONS_BY_TYPE[type]
          const reason = reasonPool[(seq + s) % reasonPool.length]
          const ts = plannedStart + 20 * (s + 1) * MINUTE
          doneBeforeStart.add(ts)
          events.push({
            taskId: id,
            type: 'snooze_clicked',
            ts,
            payload: { reason, nextRemindAt: ts + 20 * MINUTE, postponeCount: s + 1 }
          })
        }

        events.push({
          taskId: id,
          type: 'start_clicked',
          ts: actualStart,
          payload: { from: rand() < 0.6 ? 'reminder' : 'detail', postponeCount: snoozeCount }
        })

        if (pauseMin > 0) {
          const pauseAt = actualStart + Math.round(workNet / 2) * MINUTE
          events.push({ taskId: id, type: 'pause', ts: pauseAt, payload: { elapsedMs: Math.round(workNet / 2) * MINUTE } })
          events.push({ taskId: id, type: 'resume', ts: pauseAt + pauseMin * MINUTE, payload: {} })
        }

        events.push({
          taskId: id,
          type: 'complete',
          ts: actualEnd,
          payload: { completion: 100, netMs: workNet * MINUTE, totalMs: (workNet + pauseMin) * MINUTE }
        })
      }
    }
  }

  // 3 个“一直没开始”的任务：让“另有 N 件未启动”有数
  const stalled = [
    { type: 'homework', difficulty: 3, stress: 2, title: '补写实验报告' },
    { type: 'review', difficulty: 2, stress: 3, title: '复习线性代数第 4 章' },
    { type: 'group', difficulty: 3, stress: 3, title: '整理小组会议纪要' }
  ]

  stalled.forEach((item, i) => {
    const id = uid('t_')
    const plannedStart = startOfDay(now - (i + 2) * DAY) + 20 * HOUR
    tasks.push({
      id,
      title: item.title,
      type: item.type,
      plannedStart,
      deadline: plannedStart + 3 * DAY,
      estimatedMin: 45,
      difficulty: item.difficulty,
      stress: item.stress,
      interest: 2,
      energy: 2,
      actualStart: null,
      actualEnd: null,
      status: 'planned',
      completion: 0,
      postponeCount: 0,
      createdAt: plannedStart - DAY,
      updatedAt: plannedStart - DAY
    })
    events.push({
      taskId: id,
      type: 'task_created',
      ts: plannedStart - DAY,
      payload: {
        title: item.title,
        type: item.type,
        plannedStart,
        deadline: plannedStart + 3 * DAY,
        estimatedMin: 45,
        difficulty: item.difficulty,
        stress: item.stress,
        interest: 2,
        energy: 2
      }
    })
    events.push({
      taskId: id,
      type: 'reminder_sent',
      ts: plannedStart,
      payload: { scheduledFor: plannedStart, channel: 'catchup', remindAt: plannedStart }
    })
  })

  // 2 个今天/明天要做的任务：列表页不至于空
  const upcoming = [
    { title: '读完《乡土中国》前两章', type: 'homework', offsetH: 3 },
    { title: '准备小组汇报的开头', type: 'group', offsetH: 26 }
  ]

  upcoming.forEach((item) => {
    const id = uid('t_')
    const plannedStart = now + item.offsetH * HOUR
    tasks.push({
      id,
      title: item.title,
      type: item.type,
      plannedStart,
      deadline: plannedStart + 2 * DAY,
      estimatedMin: 45,
      difficulty: 3,
      stress: 3,
      interest: 3,
      energy: 3,
      actualStart: null,
      actualEnd: null,
      status: 'planned',
      completion: 0,
      postponeCount: 0,
      createdAt: now - 2 * HOUR,
      updatedAt: now - 2 * HOUR
    })
    events.push({
      taskId: id,
      type: 'task_created',
      ts: now - 2 * HOUR,
      payload: {
        title: item.title,
        type: item.type,
        plannedStart,
        deadline: plannedStart + 2 * DAY,
        estimatedMin: 45,
        difficulty: 3,
        stress: 3,
        interest: 3,
        energy: 3
      }
    })
  })

  await db.transaction('rw', db.tasks, db.events, async () => {
    await db.tasks.clear()
    await db.events.clear()
    await db.tasks.bulkAdd(tasks)
    await db.events.bulkAdd(events)
  })

  return { tasks: tasks.length, events: events.length }
}

const TITLES = {
  homework: [
    '写《社会学概论》读书报告',
    '整理实验数据并画图',
    '完成英语作文第二稿',
    '提交课程论文提纲',
    '做完第 3 次编程作业',
    '写文献综述的前两段'
  ],
  review: [
    '复习数据结构第 6 章',
    '刷高数期末真题一套',
    '背 50 个考研单词',
    '重做错题本上的选择题',
    '复习传播学笔记',
    '过一遍概率论公式'
  ],
  group: [
    '小组项目分工与排期',
    '整理论文组的参考文献',
    '准备周三的小组汇报',
    '和组员对一遍 PPT',
    '汇总小组问卷结果',
    '写小组报告的引言部分'
  ]
}
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createReminderHub } from './reminders.js'
import { buildIcs } from '../shared/ics.js'
import { buildCsv } from '../shared/csv.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')
const PORT = Number(process.env.PORT || 3001)
const CRON = process.env.REMINDER_CRON || '* * * * *'

const app = express()
const hub = createReminderHub()

app.use(express.json({ limit: '4mb' }))

/** dist/index.html 的修改时间，用来让还开着旧页面的浏览器知道该刷新了 */
function buildTime() {
  try {
    return fs.statSync(path.join(distDir, 'index.html')).mtimeMs
  } catch {
    return 0
  }
}

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'tuoyan-tupu',
    version: '0.3.0',
    built: fs.existsSync(distDir),
    build: buildTime(),
    reminders: hub.stats(),
    time: Date.now()
  })
})

/** 页面把「未来待发提醒」同步过来（内存队列，不落库） */
app.post('/api/reminders/sync', (req, res) => {
  const { deviceId, items } = req.body || {}
  const result = hub.sync(String(deviceId || ''), items)
  res.status(result.ok ? 200 : 400).json(result)
})

/** 页面打开时建立 SSE 连接；连上会把积压的提醒补发出去 */
app.get('/api/reminders/stream', (req, res) => {
  const deviceId = String(req.query.deviceId || '')
  if (!deviceId) {
    res.status(400).json({ ok: false, reason: 'missing deviceId' })
    return
  }
  hub.attach(deviceId, req, res)
})

/** 调试用：看一眼当前队列 */
app.get('/api/reminders/state', (req, res) => {
  const deviceId = String(req.query.deviceId || '')
  res.json({ now: Date.now(), ...hub.state(deviceId), stats: hub.stats() })
})

/** 日历兜底：把任务导出成 .ics */
app.post('/api/export/ics', (req, res) => {
  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks : []
  const ics = buildIcs(tasks)
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="tuoyan-plan.ics"')
  res.send(ics)
})

/** 完整数据导出（JSON）：任务 + 事件，答辩时可作为原始材料 */
app.post('/api/export/json', (req, res) => {
  const payload = req.body || {}
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="tuoyan-data.json"')
  res.send(JSON.stringify(payload, null, 2))
})

/** 任务表导出（CSV）：带偏差、延期次数，Excel 直接能开 */
app.post('/api/export/csv', (req, res) => {
  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks : []
  const net = req.body?.netByTask || {}
  const csv = buildCsv(tasks, net)
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="tuoyan-tasks.csv"')
  res.send(`\uFEFF${csv}`)
})

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false }))
  app.get('*', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
} else {
  app.get('/', (req, res) => {
    res.type('html').send(`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><title>拖延图谱</title>
<body style="font-family:system-ui;padding:40px;line-height:1.8">
  <h1>拖延图谱</h1>
  <p>还没有构建产物。开发时请访问 <code>http://localhost:5173</code>，或先执行 <code>npm run build</code>。</p>
</body></html>`)
  })
}

app.listen(PORT, () => {
  console.log(`[tuoyan] 服务已启动：http://127.0.0.1:${PORT}`)
  console.log(`[tuoyan] 提醒扫描节奏：${CRON}`)
  if (!fs.existsSync(distDir)) {
    console.log('[tuoyan] dist 还没构建，页面请走 vite（http://localhost:5173）')
  }
})

hub.start(CRON)
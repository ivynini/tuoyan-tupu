/**
 * 冒烟测试：起一个临时服务（2 秒一次扫描提醒），用本机 Edge 无头模式真实跑一遍。
 * 覆盖：页面挂载 / 建任务 / SSE 到点提醒 / 稍后开始选原因 / 服务端队列顺延 /
 *      立即开始 / 计时暂停继续收工 / 刷新后数据仍在 / 桌面与移动端布局
 *
 * 用法：npm run build && npm run smoke
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PORT = 3101
const APP_URL = process.env.SMOKE_URL || `http://127.0.0.1:${PORT}/`
const DEBUG_PORT = 9333
const PROFILE = path.resolve('.tmp-smoke-profile')
const DEVICE_ID = 'dev_smoke_test'

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function findBrowser() {
  for (const p of EDGE_CANDIDATES) if (fs.existsSync(p)) return p
  throw new Error('没找到 Edge / Chrome，无法跑冒烟测试')
}

class CDP {
  constructor(ws) {
    this.ws = ws
    this.seq = 0
    this.pending = new Map()
    this.listeners = new Map()
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message))
        else resolve(msg.result)
        return
      }
      if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params)
      }
    })
  }

  send(method, params = {}) {
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new Error(`CDP 超时：${method}`))
        }
      }, 15000)
    })
  }

  on(method, fn) {
    const list = this.listeners.get(method) || []
    list.push(fn)
    this.listeners.set(method, list)
  }

  once(method, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`等待事件超时：${method}`)), timeout)
      const handler = (params) => {
        clearTimeout(timer)
        const list = this.listeners.get(method) || []
        this.listeners.set(method, list.filter((fn) => fn !== handler))
        resolve(params)
      }
      this.on(method, handler)
    })
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true
    })
    if (res.exceptionDetails) {
      const d = res.exceptionDetails
      throw new Error(`页面脚本报错：${d.text} ${d.exception?.description || ''}`)
    }
    return res.result?.value
  }
}

async function waitFor(cdp, expression, label, timeout = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    try {
      if (await cdp.evaluate(expression)) return true
    } catch {
      /* 页面可能正在跳转 */
    }
    await sleep(250)
  }
  throw new Error(`等待超时：${label}`)
}

const checks = []
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`)
}

const pad = (n) => String(n).padStart(2, '0')
function fmtLocal(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function startServer() {
  if (!fs.existsSync(path.resolve('dist/index.html'))) {
    throw new Error('还没有 dist，先执行 npm run build')
  }
  const child = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), REMINDER_CRON: '*/2 * * * * *' },
    stdio: 'ignore',
    windowsHide: true
  })
  const started = Date.now()
  while (Date.now() - started < 15000) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/health`)
      if (res.ok) return child
    } catch {
      /* 还没起来 */
    }
    await sleep(250)
  }
  child.kill()
  throw new Error('临时服务没有起来')
}

async function main() {
  const server = await startServer()
  const browser = findBrowser()
  fs.rmSync(PROFILE, { recursive: true, force: true })

  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${PROFILE}`,
      'about:blank'
    ],
    { stdio: 'ignore', windowsHide: true }
  )

  let ws
  try {
    let target
    for (let i = 0; i < 60 && !target; i += 1) {
      try {
        const res = await fetch(
          `http://127.0.0.1:${DEBUG_PORT}/json/new?${encodeURIComponent('about:blank')}`,
          { method: 'PUT' }
        )
        if (res.ok) target = await res.json()
      } catch {
        await sleep(300)
      }
    }
    if (!target) throw new Error('浏览器调试端口没有起来')

    ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', () => reject(new Error('CDP 连接失败')), { once: true })
    })

    const cdp = new CDP(ws)
    const errors = []

    await cdp.send('Runtime.enable')
    await cdp.send('Page.enable')
    await cdp.send('Log.enable')
    cdp.on('Runtime.exceptionThrown', (p) => {
      errors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '未知异常')
    })
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description).join(' '))
    })
    cdp.on('Log.entryAdded', (p) => {
      if (p.entry.level === 'error') errors.push(p.entry.text)
    })

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 860,
      deviceScaleFactor: 1,
      mobile: false
    })

    let loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.navigate', { url: APP_URL })
    await loaded
    await sleep(700)

    // 固定设备 ID，方便核对服务端队列
    await cdp.evaluate(
      `localStorage.setItem('tuoyan-tupu.settings', JSON.stringify({ deviceId: '${DEVICE_ID}', advanceMin: 0, snoozeMin: 20, notifyPermission: 'default', lastRange: '30d' }))`
    )
    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(1200)

    check('页面挂载', await cdp.evaluate("!!document.querySelector('#app')?.children.length"))

    async function dbAll(store) {
      return cdp.evaluate(`new Promise((resolve, reject) => {
        const req = indexedDB.open('tuoyan-tupu');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('${store}', 'readonly');
          const r = tx.objectStore('${store}').getAll();
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        };
      })`)
    }

    async function createTask({ title, startAt, endAt }) {
      await cdp.evaluate("location.hash = '#/task/new'")
      await waitFor(cdp, "!!document.querySelector('[data-test=\"field-title\"]')", '新建页')
      await cdp.evaluate(`(() => {
        const set = (sel, v) => {
          const el = document.querySelector(sel);
          const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          d.set.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        set('[data-test="field-title"]', ${JSON.stringify(title)});
        set('[data-test="field-planned-start"]', '${fmtLocal(startAt)}');
        set('[data-test="field-deadline"]', '${fmtLocal(endAt)}');
        return true;
      })()`)
      await cdp.evaluate("document.querySelector('[data-test=\"btn-submit\"]').click()")
      await waitFor(cdp, "location.hash === '#/'", '提交后回到列表')
      const all = await dbAll('tasks')
      const task = all.find((t) => t.title === title)
      return { id: task?.id, hash: await cdp.evaluate('location.hash') }
    }

    // ---------- 任务 1：到点提醒 → 稍后开始 → 选原因 ----------
    await cdp.evaluate("location.hash = '#/task/new'")
    await waitFor(cdp, "!!document.querySelector('[data-test=\"field-title\"]')", '新建页')
    await cdp.evaluate("document.querySelector('[data-test=\"quick-planned-2\"]').click()")
    await sleep(200)
    const quickState = await cdp.evaluate(`(() => {
      const btn = document.querySelector('[data-test="quick-planned-2"]');
      return {
        active: btn.classList.contains('is-active'),
        value: document.querySelector('[data-test="field-planned-start"]').value
      };
    })()`)
    check(
      '快捷时间按钮点后高亮并回填',
      quickState.active && quickState.value.endsWith('09:00'),
      JSON.stringify(quickState)
    )

    const now1 = Date.now()
    const task1 = await createTask({
      title: '冒烟测试·写读书笔记',
      startAt: new Date(now1 + 7000),
      endAt: new Date(now1 + 26 * 3600 * 1000)
    })
    check('新建后回到任务列表', task1.hash === '#/', task1.hash)
    check('任务已落库', !!task1.id, task1.id)

    await waitFor(cdp, "!!document.querySelector('[data-test=\"reminder-task\"]')", '提醒卡出现', 30000)
    const cardText = await cdp.evaluate(
      "document.querySelector('[data-test=\"reminder-task\"]').innerText"
    )
    check('SSE 提醒卡弹出', cardText.includes('写读书笔记'), cardText)

    await cdp.evaluate("document.querySelector('[data-test=\"reminder-snooze\"]').click()")
    await sleep(300)
    const confirmDisabled = await cdp.evaluate(
      "document.querySelector('[data-test=\"reminder-confirm-snooze\"]').disabled"
    )
    check('未选原因时不能确认顺延', confirmDisabled === true)

    await cdp.evaluate("document.querySelector('[data-test=\"reason-r10\"]').click()")
    await sleep(200)
    const customInputReady = await cdp.evaluate(
      "!!document.querySelector('[data-test=\"reason-custom\"]')"
    )
    check('选「其他」后出现自定义输入框', customInputReady)
    const confirmAfterCustomPick = await cdp.evaluate(
      "document.querySelector('[data-test=\"reminder-confirm-snooze\"]').disabled"
    )
    check('自己写的原因没填时不能确认', confirmAfterCustomPick === true)

    await cdp.evaluate(`(() => {
      const el = document.querySelector('[data-test="reason-custom"]');
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(el, '在等老师回复');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await sleep(200)
    await cdp.evaluate("document.querySelector('[data-test=\"reminder-confirm-snooze\"]').click()")
    await sleep(700)

    const cardGone = await cdp.evaluate("!document.querySelector('[data-test=\"reminder-task\"]')")
    check('顺延后提醒卡关闭', cardGone)

    // 顺延之后应该弹一条拖延提醒，可以把人拽回来
    check(
      '顺延后弹出拖延提醒',
      await cdp.evaluate("!!document.querySelector('[data-test=\"warn-overlay\"]')")
    )
    const warnText = await cdp.evaluate(
      "document.querySelector('[data-test=\"warn-text\"]')?.innerText || ''"
    )
    check('拖延提醒有文案', warnText.length > 10, warnText.slice(0, 24))
    await cdp.evaluate("document.querySelector('[data-test=\"warn-dismiss\"]').click()")
    await sleep(300)
    check(
      '点「知道了，仍要延后」后关闭',
      await cdp.evaluate("!document.querySelector('[data-test=\"warn-overlay\"]')")
    )

    const tasks1 = await dbAll('tasks')
    const t1 = tasks1.find((t) => t.title === '冒烟测试·写读书笔记')
    const events1 = await dbAll('events')
    const snoozeEvent = events1.find((e) => e.taskId === t1?.id && e.type === 'snooze_clicked')
    check('任务记录顺延次数', t1?.postponeCount === 1, String(t1?.postponeCount))
    check('顺延原因写入事件', snoozeEvent?.payload?.reason === 'r10', snoozeEvent?.payload?.reason)
    check(
      '自定义原因内容写入事件',
      snoozeEvent?.payload?.custom === '在等老师回复',
      snoozeEvent?.payload?.custom
    )

    const stateRes = await fetch(`http://127.0.0.1:${PORT}/api/reminders/state?deviceId=${DEVICE_ID}`)
    const state = await stateRes.json()
    const queued = (state.items || []).find((i) => i.taskId === t1?.id)
    const minutesAhead = queued ? Math.round((queued.at - Date.now()) / 60000) : null
    check('服务端队列已顺延 20 分钟', minutesAhead !== null && minutesAhead >= 19, `${minutesAhead} 分钟`)

    // ---------- 拖延提醒里点「还是现在开始」 ----------
    const nowWarn = Date.now()
    const taskWarn = await createTask({
      title: '冒烟测试·拖延提醒',
      startAt: new Date(nowWarn + 7000),
      endAt: new Date(nowWarn + 30 * 3600 * 1000)
    })
    await waitFor(
      cdp,
      "document.querySelector('[data-test=\"reminder-task\"]')?.innerText.includes('拖延提醒')",
      '拖延提醒的提醒卡',
      30000
    )
    await cdp.evaluate("document.querySelector('[data-test=\"reminder-snooze\"]').click()")
    await sleep(250)
    await cdp.evaluate("document.querySelector('[data-test=\"reason-r1\"]').click()")
    await sleep(200)
    await cdp.evaluate("document.querySelector('[data-test=\"reminder-confirm-snooze\"]').click()")
    await sleep(700)
    check(
      '顺延后弹出拖延提醒',
      await cdp.evaluate("!!document.querySelector('[data-test=\"warn-overlay\"]')")
    )
    await cdp.evaluate("document.querySelector('[data-test=\"warn-start\"]').click()")
    await waitFor(
      cdp,
      `location.hash === '#/task/${taskWarn.id}'`,
      '跳到任务详情',
      10000
    )
    await sleep(400)
    const tasksAfterWarn = await dbAll('tasks')
    const tWarn = tasksAfterWarn.find((t) => t.id === taskWarn.id)
    check('拖延提醒里点「还是现在开始」直接进计时', tWarn?.status === 'running', tWarn?.status)
    check(
      '点「还是现在开始」后跳到对应任务',
      await cdp.evaluate(`document.querySelector('[data-test="detail-title"]')?.innerText.includes('拖延提醒')`),
      await cdp.evaluate('location.hash')
    )
    check(
      '跳到任务后计时器在走',
      await cdp.evaluate("!!document.querySelector('[data-test=\"timer-panel\"]')")
    )
    check(
      '点「还是现在开始」后弹窗关闭',
      await cdp.evaluate("!document.querySelector('[data-test=\"warn-overlay\"]')")
    )

    // ---------- 编辑 ----------
    await cdp.evaluate(`location.hash = '#/task/${task1.id}'`)
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"btn-edit\"]').click()")
    await waitFor(cdp, "!!document.querySelector('[data-test=\"field-title\"]')", '编辑表单')
    await cdp.evaluate(`(() => {
      const el = document.querySelector('[data-test="field-title"]');
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(el, '冒烟测试·写读书笔记（已改）');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await cdp.evaluate("document.querySelector('[data-test=\"btn-submit\"]').click()")
    await waitFor(
      cdp,
      "document.querySelector('[data-test=\"detail-title\"]')?.innerText.includes('已改')",
      '编辑保存'
    )
    check('编辑保存成功', true)

    // ---------- 任务 2：立即开始 → 计时 → 暂停/继续 → 收工 ----------
    const now2 = Date.now()
    const task2 = await createTask({
      title: '冒烟测试·复习第三章',
      startAt: new Date(now2 + 6000),
      endAt: new Date(now2 + 30 * 3600 * 1000)
    })

    await waitFor(
      cdp,
      "document.querySelector('[data-test=\"reminder-task\"]')?.innerText.includes('复习第三章')",
      '第二条提醒卡',
      30000
    )
    await cdp.evaluate("document.querySelector('[data-test=\"reminder-start\"]').click()")
    await sleep(600)

    const tasks2 = await dbAll('tasks')
    const t2 = tasks2.find((t) => t.title === '冒烟测试·复习第三章')
    check('从提醒卡立即开始', t2?.status === 'running' && !!t2?.actualStart, t2?.status)

    const events2 = await dbAll('events')
    const startEvent = events2.find((e) => e.taskId === t2?.id && e.type === 'start_clicked')
    check('开始来源记为提醒卡', startEvent?.payload?.from === 'reminder', startEvent?.payload?.from)

    check(
      '提醒卡点「立即开始」后跳到对应任务',
      await cdp.evaluate(`location.hash === '#/task/${task2.id}'`),
      await cdp.evaluate('location.hash')
    )
    check(
      '提醒卡「立即开始」落地就是任务页',
      await cdp.evaluate(
        "document.querySelector('[data-test=\"detail-title\"]')?.innerText.includes('复习第三章')"
      )
    )

    await cdp.evaluate(`location.hash = '#/task/${task2.id}'`)
    await sleep(600)
    check('详情出现计时面板', await cdp.evaluate("!!document.querySelector('[data-test=\"timer-panel\"]')"))
    const backBox = await cdp.evaluate(`(() => {
      const b = document.querySelector('[data-test="btn-back"]');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return {
        h: Math.round(r.height),
        fs: Math.round(parseFloat(getComputedStyle(b).fontSize)),
        bg: getComputedStyle(b).backgroundColor
      };
    })()`)
    check('返回按钮更大', backBox?.h >= 43 && backBox?.fs >= 15, JSON.stringify(backBox))
    check('返回按钮是白底', backBox?.bg === 'rgb(255, 255, 255)', backBox?.bg)
    const clockText = await cdp.evaluate(
      "document.querySelector('[data-test=\"timer-clock\"]')?.innerText || ''"
    )
    check('计时器在走', /^\d+:\d{2}$/.test(clockText), clockText)

    await cdp.evaluate("document.querySelector('[data-test=\"timer-pause\"]').click()")
    await sleep(500)
    const paused = (await dbAll('tasks')).find((t) => t.id === t2?.id)
    check('暂停写入状态', paused?.status === 'paused', paused?.status)

    await cdp.evaluate("document.querySelector('[data-test=\"timer-resume\"]').click()")
    await sleep(500)
    const resumed = (await dbAll('tasks')).find((t) => t.id === t2?.id)
    check('继续恢复计时', resumed?.status === 'running', resumed?.status)

    await cdp.evaluate("document.querySelector('[data-test=\"timer-finish\"]').click()")
    await sleep(400)
    await cdp.evaluate(
      "[...document.querySelectorAll('.completion-chips .chip')].find((b) => b.textContent.includes('全部完成'))?.click()"
    )
    await sleep(200)
    await cdp.evaluate(
      "[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '记录收工')?.click()"
    )
    await sleep(700)
    const finished = (await dbAll('tasks')).find((t) => t.id === t2?.id)
    check('收工后状态完成', finished?.status === 'done' && finished?.completion === 100, finished?.status)

    const events3 = await dbAll('events')
    const pauseEv = events3.find((e) => e.taskId === t2?.id && e.type === 'pause')
    const resumeEv = events3.find((e) => e.taskId === t2?.id && e.type === 'resume')
    const completeEv = events3.find((e) => e.taskId === t2?.id && e.type === 'complete')
    check('暂停/继续/收工都有事件', !!pauseEv && !!resumeEv && !!completeEv)
    check('收工记录了净用时', typeof completeEv?.payload?.netMs === 'number', String(completeEv?.payload?.netMs))

    // ---------- 部分完成 → 未完成栏；搁置 → 重启 / 标为完成 ----------
    const now3 = Date.now()
    const task3 = await createTask({
      title: '冒烟测试·只做一半',
      startAt: new Date(now3 + 20 * 3600 * 1000),
      endAt: new Date(now3 + 40 * 3600 * 1000)
    })
    await cdp.evaluate(`location.hash = '#/task/${task3.id}'`)
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"btn-start\"]').click()")
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"timer-finish\"]').click()")
    await sleep(400)
    await cdp.evaluate(
      "[...document.querySelectorAll('.completion-chips .chip')].find((b) => b.textContent.includes('一半'))?.click()"
    )
    await sleep(200)
    await cdp.evaluate(
      "[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '记录收工')?.click()"
    )
    await sleep(700)
    const half = (await dbAll('tasks')).find((t) => t.id === task3.id)
    check(
      '部分完成不计入已完成',
      half?.status === 'done' && half?.completion === 50,
      `${half?.status}/${half?.completion}`
    )

    await cdp.evaluate("location.hash = '#/'")
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"tab-active\"]').click()")
    await sleep(300)
    const halfCard = await cdp.evaluate(`(() => {
      const card = [...document.querySelectorAll('[data-test="task-card"]')]
        .find((c) => c.innerText.includes('只做一半'));
      if (!card) return null;
      return {
        status: card.querySelector('[data-test="card-status"]')?.innerText || '',
        progress: !!card.querySelector('[data-test="card-progress"]')
      };
    })()`)
    check(
      '部分完成落在未完成栏并显示百分比',
      !!halfCard && halfCard.status.includes('50%') && halfCard.progress,
      JSON.stringify(halfCard)
    )

    // 先不做了 → 未完成 → 重启 → 再搁置 → 标为完成
    async function dropAndConfirm(taskId) {
      await cdp.evaluate(`location.hash = '#/task/${taskId}'`)
      await sleep(500)
      await cdp.evaluate("document.querySelector('[data-test=\"btn-drop\"]').click()")
      await sleep(400)
      await cdp.evaluate(
        "[...document.querySelectorAll('.el-message-box__btns button')].find((b) => b.textContent.includes('先放下'))?.click()"
      )
      await sleep(600)
    }

    await dropAndConfirm(task1.id)
    const dropped = (await dbAll('tasks')).find((t) => t.id === task1.id)
    check('搁置后状态为已搁置', dropped?.status === 'dropped', dropped?.status)

    await cdp.evaluate("location.hash = '#/'")
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"tab-active\"]').click()")
    await sleep(300)
    const dropCard = await cdp.evaluate(`(() => {
      const card = [...document.querySelectorAll('[data-test="task-card"]')].find((c) => c.innerText.includes('已改'));
      return card
        ? {
            restart: !!card.querySelector('[data-test="card-restart"]'),
            markdone: !!card.querySelector('[data-test="card-markdone"]')
          }
        : null;
    })()`)
    check(
      '搁置任务在未完成栏且有重启/标为完成按钮',
      !!dropCard && dropCard.restart && dropCard.markdone,
      JSON.stringify(dropCard)
    )

    await cdp.evaluate(`(() => {
      const card = [...document.querySelectorAll('[data-test="task-card"]')].find((c) => c.innerText.includes('已改'));
      card.querySelector('[data-test="card-restart"]').click();
    })()`)
    await sleep(600)
    const restarted = (await dbAll('tasks')).find((t) => t.id === task1.id)
    check('重启后回到待办', restarted?.status === 'planned', restarted?.status)

    await dropAndConfirm(task1.id)
    await cdp.evaluate("location.hash = '#/'")
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"tab-active\"]').click()")
    await sleep(300)
    await cdp.evaluate(`(() => {
      const card = [...document.querySelectorAll('[data-test="task-card"]')].find((c) => c.innerText.includes('已改'));
      card.querySelector('[data-test="card-markdone"]').click();
    })()`)
    await sleep(700)
    const marked = (await dbAll('tasks')).find((t) => t.id === task1.id)
    check(
      '标为完成写入 100%',
      marked?.status === 'done' && marked?.completion === 100,
      `${marked?.status}/${marked?.completion}`
    )

    await cdp.evaluate("document.querySelector('[data-test=\"tab-done\"]').click()")
    await sleep(300)
    const inDoneTab = await cdp.evaluate(
      "[...document.querySelectorAll('[data-test=\"task-card\"]')].some((c) => c.innerText.includes('已改'))"
    )
    check('标为完成后进入已完成栏', inDoneTab)

    const reactEv = (await dbAll('events')).find(
      (e) => e.taskId === task1.id && e.type === 'reactivated'
    )
    check('重启写入事件', !!reactEv, reactEv?.payload?.to)

    // ---------- 截图 ----------
    const shotDir = path.resolve('docs/shots')
    fs.mkdirSync(shotDir, { recursive: true })
    const shot = async (name) => {
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' })
      fs.writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(r.data, 'base64'))
    }

    const shotFull = async (name) => {
      const metrics = await cdp.send('Page.getLayoutMetrics')
      const size = metrics.cssContentSize || metrics.contentSize
      const clip = {
        x: 0,
        y: 0,
        width: Math.ceil(size.width),
        height: Math.min(Math.ceil(size.height), 6000),
        scale: 1
      }
      const r = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip
      })
      fs.writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(r.data, 'base64'))
    }

    await cdp.evaluate("location.hash = '#/'")
    await sleep(600)
    await shot('desktop-list')

    await cdp.evaluate("location.hash = '#/settings'")
    await sleep(500)
    await cdp.evaluate("document.querySelector('[data-test=\"btn-preview\"]').click()")
    await sleep(500)
    await shot('desktop-reminder')
    await cdp.evaluate("document.querySelector('.rc-close')?.click()")
    await sleep(300)

    // ---------- 外观：个性化壁纸 ----------
    check('壁纸区有预设可选', (await cdp.evaluate("document.querySelectorAll('[data-test^=\"wall-preset-\"]').length")) >= 3)
    await cdp.evaluate("document.querySelector('[data-test=\"wall-preset-2\"]').click()")
    await sleep(900)
    const wallState = await cdp.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem('tuoyan-tupu.settings') || '{}');
      return {
        wallpaper: s.wallpaper || '',
        bg: getComputedStyle(document.body).backgroundImage,
        dark: document.documentElement.classList.contains('wallpaper-dark')
      };
    })()`)
    check('选壁纸后写进设置', wallState.wallpaper.startsWith('preset:'), wallState.wallpaper)
    check('壁纸铺到页面背景', /url\(/.test(wallState.bg), wallState.bg.slice(0, 46))
    check('深色壁纸自动切成亮色文字', wallState.dark === true)

    await cdp.evaluate(`(() => {
      const el = document.querySelector('[data-test="wall-opacity"]');
      const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      d.set.call(el, '40');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
    await sleep(400)
    const opacityState = await cdp.evaluate(`(() => {
      const s = JSON.parse(localStorage.getItem('tuoyan-tupu.settings') || '{}');
      return { v: s.wallpaperOpacity, bg: getComputedStyle(document.body).backgroundImage };
    })()`)
    check('透明度写回设置', opacityState.v === 40, String(opacityState.v))
    check('透明度改的是覆盖层', /0\.6/.test(opacityState.bg), opacityState.bg.slice(0, 46))

    await cdp.evaluate("document.querySelector('[data-test=\"wall-none\"]').click()")
    await sleep(400)
    const wallCleared = await cdp.evaluate(`(() => ({
      bg: getComputedStyle(document.body).backgroundImage,
      dark: document.documentElement.classList.contains('wallpaper-dark')
    }))()`)
    check('选回「无壁纸」后背景清掉', wallCleared.bg === 'none', wallCleared.bg)
    check('清掉壁纸后取消亮色文字', wallCleared.dark === false)

    // ---------- 移动端 ----------
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    })
    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(1000)
    await cdp.evaluate("location.hash = '#/'")
    await sleep(500)

    const widthInfo = await cdp.evaluate(
      'document.documentElement.scrollWidth + " / " + window.innerWidth'
    )
    check(
      '移动端无横向溢出',
      await cdp.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),
      widthInfo
    )
    check(
      '移动端底部导航出现',
      await cdp.evaluate("getComputedStyle(document.querySelector('.tabbar')).display === 'flex'")
    )
    await shot('mobile-list')

    await cdp.evaluate(`location.hash = '#/task/${task2.id}'`)
    await sleep(600)
    await shot('mobile-detail')

    await cdp.evaluate("location.hash = '#/task/new'")
    await sleep(600)
    const quickRow = await cdp.evaluate(`(() => {
      const row = document.querySelector('[data-test="quick-planned-0"]')?.parentElement;
      if (!row) return null;
      const rows = new Set([...row.children].map((c) => Math.round(c.getBoundingClientRect().top)));
      return {
        rows: rows.size,
        overflow: row.scrollWidth > row.clientWidth + 1,
        width: row.clientWidth
      };
    })()`)
    check(
      '手机上新任务页的时间按钮一行排下',
      !!quickRow && quickRow.rows === 1 && !quickRow.overflow,
      JSON.stringify(quickRow)
    )
    await shot('mobile-new')

    // ---------- 报告：清空 → 空态 → 演示数据 → 六项指标 ----------
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 860,
      deviceScaleFactor: 1,
      mobile: false
    })
    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(900)

    await cdp.evaluate("location.hash = '#/settings'")
    await waitFor(cdp, "!!document.querySelector('[data-test=\"btn-clear\"]')", '设置页')
    await cdp.evaluate("document.querySelector('[data-test=\"btn-clear\"]').click()")
    await sleep(400)
    await cdp.evaluate(
      "[...document.querySelectorAll('.el-message-box__btns button')].find((b) => b.textContent.includes('全部删除'))?.click()"
    )
    await sleep(900)

    await cdp.evaluate("location.hash = '#/report'")
    await sleep(900)
    check(
      '清空后报告是空态',
      await cdp.evaluate("!!document.querySelector('[data-test=\"btn-seed\"]')")
    )

    // 样本不足：只放 1 个任务，六张卡都应该锁定并说明还差多少
    await cdp.evaluate(`new Promise((resolve, reject) => {
      const req = indexedDB.open('tuoyan-tupu');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('tasks', 'readwrite');
        tx.objectStore('tasks').put({
          id: 't_locked_test',
          title: '只记了一条的任务',
          type: 'homework',
          plannedStart: Date.now() + 2 * 3600 * 1000,
          deadline: Date.now() + 24 * 3600 * 1000,
          estimatedMin: 45,
          difficulty: 3, stress: 3, interest: 3, energy: 3,
          actualStart: null, actualEnd: null,
          status: 'planned', completion: 0, postponeCount: 0,
          createdAt: Date.now() - 7200 * 1000, updatedAt: Date.now()
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    })`)

    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(900)
    await cdp.evaluate("location.hash = '#/report'")
    await waitFor(
      cdp,
      "document.querySelectorAll('[data-metric]').length === 6",
      '六张锁定的指标卡',
      15000
    )
    check(
      '样本不足时六张卡都提示还差多少',
      (await cdp.evaluate("document.querySelectorAll('[data-test=\"metric-locked\"]').length")) === 6
    )
    const lockedText = await cdp.evaluate(
      "document.querySelector('[data-test=\"metric-locked\"] .metric__lock-title')?.innerText || ''"
    )
    check('锁定文案具体到数量', /再记录 \d+/.test(lockedText), lockedText)

    // 换成演示数据
    await cdp.evaluate(`new Promise((resolve, reject) => {
      const req = indexedDB.open('tuoyan-tupu');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['tasks', 'events'], 'readwrite');
        tx.objectStore('tasks').clear();
        tx.objectStore('events').clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    })`)
    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(900)
    await cdp.evaluate("location.hash = '#/report'")
    await sleep(600)

    await cdp.evaluate("document.querySelector('[data-test=\"btn-seed\"]').click()")
    await sleep(400)
    await cdp.evaluate(
      "[...document.querySelectorAll('.el-message-box__btns button')].find((b) => b.textContent.trim() === '载入')?.click()"
    )
    await waitFor(
      cdp,
      "document.querySelectorAll('[data-metric]').length === 6",
      '六张指标卡',
      20000
    )
    await sleep(900)

    check('六项指标全部渲染', (await cdp.evaluate("document.querySelectorAll('[data-metric]').length")) === 6)
    check(
      '演示数据足够解锁全部指标',
      !(await cdp.evaluate("!!document.querySelector('[data-test=\"metric-locked\"]')"))
    )

    // 画布边缘有像素 = 有文字被裁掉了
    const clippedCharts = await cdp.evaluate(`(() => {
      return [...document.querySelectorAll('.chartbox')].map((box) => {
        const cv = box.querySelector('canvas');
        if (!cv) return null;
        const ctx = cv.getContext('2d');
        const w = cv.width, h = cv.height;
        const d = ctx.getImageData(0, 0, w, h).data;
        const ink = (x, y) => d[(y * w + x) * 4 + 3] > 40;
        let n = 0;
        for (let y = 0; y < h; y++) { if (ink(0, y)) n++; if (ink(w - 1, y)) n++; }
        for (let x = 0; x < w; x++) { if (ink(x, 0)) n++; if (ink(x, h - 1)) n++; }
        return n > 0 ? { name: box.closest('.metric')?.dataset?.metric, n } : null;
      }).filter(Boolean);
    })()`)
    check('图表文字没有被画布裁掉', clippedCharts.length === 0, JSON.stringify(clippedCharts))

    const startupCard = await cdp.evaluate(
      "document.querySelector('[data-metric=\"按时启动率\"]').innerText"
    )
    check('按时启动率有数值', /%/.test(startupCard), startupCard.replace(/\n/g, ' ').slice(0, 46))

    check(
      'Top3 情境有 3 条',
      (await cdp.evaluate("document.querySelectorAll('.top3__item').length")) === 3
    )
    check(
      '热力图已绘制',
      (await cdp.evaluate(
        "document.querySelectorAll('[data-metric=\"高拖延情境 Top3\"] canvas').length"
      )) >= 1
    )
    check(
      '生成了可执行建议',
      (await cdp.evaluate("document.querySelectorAll('[data-test=\"insights\"] li').length")) >= 2
    )

    // 导出（真实下载到临时目录）
    const dlDir = path.resolve('.tmp-downloads')
    fs.rmSync(dlDir, { recursive: true, force: true })
    fs.mkdirSync(dlDir, { recursive: true })
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir })

    await cdp.evaluate("document.querySelector('[data-test=\"export-csv\"]').click()")
    let csvFile = null
    for (let i = 0; i < 24 && !csvFile; i += 1) {
      await sleep(250)
      csvFile = fs.readdirSync(dlDir).find((f) => f.endsWith('.csv'))
    }
    const csvText = csvFile ? fs.readFileSync(path.join(dlDir, csvFile), 'utf8') : ''
    check(
      'CSV 导出成功',
      !!csvFile && csvText.includes('任务ID') && csvText.split('\r\n').length > 40,
      `${csvFile || '无文件'} · ${csvText.split('\r\n').length} 行`
    )

    await cdp.evaluate("document.querySelector('[data-test=\"export-json\"]').click()")
    let jsonFile = null
    for (let i = 0; i < 24 && !jsonFile; i += 1) {
      await sleep(250)
      jsonFile = fs.readdirSync(dlDir).find((f) => f.endsWith('.json'))
    }
    let jsonData = null
    try {
      jsonData = jsonFile ? JSON.parse(fs.readFileSync(path.join(dlDir, jsonFile), 'utf8')) : null
    } catch {
      jsonData = null
    }
    check(
      'JSON 导出包含任务与事件',
      !!jsonData && jsonData.tasks.length > 40 && jsonData.events.length > 100,
      `${jsonData?.tasks?.length ?? 0} 任务 / ${jsonData?.events?.length ?? 0} 事件`
    )

    await shotFull('desktop-report')

    // 报告页在移动端的表现
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    })
    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(1200)
    await cdp.evaluate("location.hash = '#/report'")
    await sleep(1200)
    check(
      '移动端报告无横向溢出',
      await cdp.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
    )
    await shotFull('mobile-report')

    // ---------- 补发：直接塞一条错过时间的任务，刷新后应补出提醒 ----------
    await cdp.evaluate(`new Promise((resolve, reject) => {
      const req = indexedDB.open('tuoyan-tupu');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('tasks', 'readwrite');
        tx.objectStore('tasks').put({
          id: 't_catchup_test',
          title: '补发测试·整理笔记',
          type: 'review',
          plannedStart: Date.now() - 30 * 60000,
          deadline: Date.now() + 24 * 3600 * 1000,
          estimatedMin: 30,
          difficulty: 3, stress: 2, interest: 3, energy: 3,
          actualStart: null, actualEnd: null,
          status: 'planned', completion: 0, postponeCount: 0,
          createdAt: Date.now() - 3600000, updatedAt: Date.now()
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    })`)

    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.reload', { ignoreCache: true })
    await loaded
    await sleep(1400)

    const catchupCard = await cdp.evaluate(
      "document.querySelector('[data-test=\"reminder-task\"]')?.innerText || ''"
    )
    check('重新打开后补发提醒', catchupCard.includes('补发测试'), catchupCard)

    const catchupBadge = await cdp.evaluate(
      "document.querySelector('.reminder-card .rc-head .badge')?.innerText || ''"
    )
    check('补发卡带「补发」标记', catchupBadge === '补发', catchupBadge)

    // ---------- ?demo=1 自动灌数据 ----------
    await cdp.evaluate(`new Promise((resolve, reject) => {
      const req = indexedDB.open('tuoyan-tupu');
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['tasks', 'events'], 'readwrite');
        tx.objectStore('tasks').clear();
        tx.objectStore('events').clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    })`)
    loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.navigate', { url: `${APP_URL}?demo=1` })
    await loaded
    await sleep(1800)
    const demoCount = (await dbAll('tasks')).length
    check('?demo=1 自动载入演示数据', demoCount >= 40, `${demoCount} 个任务`)

    check('无控制台异常', errors.length === 0, errors.slice(0, 3).join(' | '))

    const failed = checks.filter((c) => !c.ok)
    console.log(`\n${checks.length - failed.length}/${checks.length} 项通过`)
    if (failed.length) process.exitCode = 1
  } finally {
    try {
      ws?.close()
    } catch {
      /* ignore */
    }
    child.kill()
    server.kill()
    await sleep(400)
    try {
      fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3 })
    } catch {
      /* 浏览器可能还占着文件 */
    }
  }
}

main().catch((err) => {
  console.error('冒烟测试中断：', err.message)
  process.exitCode = 1
})

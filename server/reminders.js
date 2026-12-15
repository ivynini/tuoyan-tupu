import cron from 'node-cron'

const MAX_ITEMS = 100

/**
 * 内存提醒队列（不落库）：
 * 每个设备一份待发提醒，node-cron 每分钟扫一次，到点的通过 SSE 推给已打开的页面；
 * 页面没打开就把 delivered 留成 false，下次连上时补发。
 */
export function createReminderHub() {
  const devices = new Map()

  function deviceOf(deviceId) {
    if (!devices.has(deviceId)) {
      devices.set(deviceId, { items: new Map(), clients: new Set() })
    }
    return devices.get(deviceId)
  }

  function send(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    } catch {
      /* 连接已断，交给 close 处理 */
    }
  }

  function sync(deviceId, items) {
    if (!deviceId) return { ok: false, reason: 'missing deviceId' }
    const d = deviceOf(deviceId)
    const next = new Map()

    for (const raw of Array.isArray(items) ? items.slice(0, MAX_ITEMS) : []) {
      const taskId = String(raw?.taskId || '')
      const at = Number(raw?.at)
      if (!taskId || !Number.isFinite(at)) continue

      const prev = d.items.get(taskId)
      const sameTime = prev && Math.abs(prev.at - at) < 1000
      next.set(taskId, {
        taskId,
        title: String(raw?.title || ''),
        at,
        sent: sameTime ? prev.sent : false,
        delivered: sameTime ? prev.delivered : false
      })
    }

    d.items = next
    return { ok: true, count: next.size }
  }

  function attach(deviceId, req, res) {
    const d = deviceOf(deviceId)
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    })
    res.write(': connected\n\n')
    if (typeof res.flushHeaders === 'function') res.flushHeaders()
    if (typeof res.setTimeout === 'function') res.setTimeout(0)

    d.clients.add(res)

    // 补发：之前已经触发、但当时没有页面在线
    for (const item of d.items.values()) {
      if (item.sent && !item.delivered) {
        send(res, 'reminder', {
          taskId: item.taskId,
          title: item.title,
          at: item.at,
          catchup: true
        })
        item.delivered = true
      }
    }

    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n')
      } catch {
        /* ignore */
      }
    }, 20000)

    const cleanup = () => {
      clearInterval(ping)
      d.clients.delete(res)
    }
    req.on('close', cleanup)
    res.on('close', cleanup)
  }

  function tick(now = Date.now()) {
    const fired = []
    for (const [deviceId, d] of devices) {
      for (const item of d.items.values()) {
        if (item.sent || item.at > now) continue
        item.sent = true
        item.delivered = false

        const payload = { taskId: item.taskId, title: item.title, at: item.at, catchup: false }
        for (const res of d.clients) {
          send(res, 'reminder', payload)
          item.delivered = true
        }
        if (item.delivered) fired.push({ deviceId, taskId: item.taskId, at: item.at })
      }
    }
    return fired
  }

  function start(expr = '* * * * *') {
    return cron.schedule(expr, () => {
      const fired = tick()
      if (fired.length) {
        console.log(`[tuoyan] 到点提醒 ${fired.length} 条：${fired.map((f) => f.taskId).join(', ')}`)
      }
    })
  }

  function stats() {
    const out = {}
    for (const [id, d] of devices) out[id] = { items: d.items.size, clients: d.clients.size }
    return out
  }

  function state(deviceId) {
    const d = devices.get(deviceId)
    if (!d) return { deviceId, items: [], clients: 0 }
    return {
      deviceId,
      clients: d.clients.size,
      items: [...d.items.values()].map((i) => ({
        taskId: i.taskId,
        title: i.title,
        at: i.at,
        sent: i.sent,
        delivered: i.delivered
      }))
    }
  }

  return { sync, attach, tick, start, stats, state }
}
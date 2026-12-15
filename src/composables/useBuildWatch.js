import { onMounted, onUnmounted } from 'vue'
import { probeApi } from '../services/apiStatus'

/**
 * 新版本自愈：页面开着的时候重新 build 了，旧 JS 还在内存里跑，
 * 点了新功能会「没反应」。这里定期问一下服务端 dist 的构建时间，
 * 和自己这份 index.html 的 Last-Modified 对不上就自动刷新。
 *
 * 只对生产构建生效；开发模式由 Vite 热更新负责。
 */
export function useBuildWatch() {
  if (!import.meta.env.PROD) return

  const own = Date.parse(document.lastModified)
  if (!Number.isFinite(own) || own < 1e12) return

  let timer = null
  let checking = false
  let reloaded = false

  const GUARD_KEY = 'tuoyan-tupu.buildReload'

  function reloadOnce(serverBuild) {
    // 刷过一次还是对不上（比如中间有缓存），就别来回刷了
    let last = 0
    try {
      last = Number(sessionStorage.getItem(GUARD_KEY)) || 0
    } catch {
      /* 隐私模式读不到就算了 */
    }
    if (Math.abs(last - serverBuild) < 1000) return
    try {
      sessionStorage.setItem(GUARD_KEY, String(serverBuild))
    } catch {
      /* 同上 */
    }
    reloaded = true
    window.location.reload()
  }

  async function check() {
    if (checking || reloaded) return
    checking = true
    try {
      // 纯静态部署没有 /api，这里自然跳过
      if (!(await probeApi())) return
      const res = await fetch('/api/health', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      const serverBuild = Number(data.build)
      if (!Number.isFinite(serverBuild) || serverBuild <= 0) return
      // 两边都来自同一份 index.html 的 mtime，容忍 2 秒误差
      if (Math.abs(Math.floor(serverBuild / 1000) - Math.floor(own / 1000)) > 2) {
        reloadOnce(serverBuild)
      }
    } catch {
      /* 断网 / 服务没起：下次再说 */
    } finally {
      checking = false
    }
  }

  const onVisible = () => {
    if (document.visibilityState === 'visible') check()
  }

  onMounted(() => {
    timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', onVisible)
    setTimeout(check, 4000)
  })

  onUnmounted(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
  })
}
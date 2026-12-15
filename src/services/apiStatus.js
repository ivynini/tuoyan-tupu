import { ref } from 'vue'

/**
 * 服务端在不在。
 * 纯静态部署（GitHub Pages）时没有 /api，这个值一直是 false，
 * 提醒就只走「页面内 30 秒扫描」这条路，功能不受影响。
 */
export const apiOnline = ref(false)

/** 纯静态构建（GitHub Pages）时直接认作没有后端，不去请求 /api，省得控制台飘 404 */
const FORCED_STATIC = import.meta.env.VITE_STATIC === '1'

export async function probeApi() {
  if (FORCED_STATIC) {
    apiOnline.value = false
    return false
  }
  if (apiOnline.value) return true
  try {
    const res = await fetch('/api/health', { cache: 'no-store' })
    const data = res.ok ? await res.json().catch(() => null) : null
    apiOnline.value = data?.ok === true
  } catch {
    apiOnline.value = false
  }
  return apiOnline.value
}

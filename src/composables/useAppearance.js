import { onMounted, watch } from 'vue'
import { useSettingsStore } from '../stores/settings'
import { resolveWallpaper } from '../services/wallpapers'

/**
 * 把设置里的壁纸套到页面上。
 * 只做「增量覆盖」：没设置时清掉内联样式，回落到 base.css 的默认底色。
 */
const BG_RGB = '244, 246, 251' // 与 tokens 里的 --c-bg 一致
const BG_LUM = 0.964 // 这个底色的感知亮度（0~1）

/** 用 canvas 采样图片平均亮度，返回 0~1；失败返回 null */
function detectBrightness(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const s = 32
        const canvas = document.createElement('canvas')
        canvas.width = s
        canvas.height = s
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, s, s)
        const data = ctx.getImageData(0, 0, s, s).data
        let sum = 0
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        }
        resolve(sum / (data.length / 4) / 255)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export function useAppearance() {
  const settings = useSettingsStore()
  const root = document.documentElement
  let activeSrc = ''
  let objectUrl = null
  let imgLum = null // 壁纸本身的平均亮度缓存
  let detectToken = 0 // 防止异步检测结果串台

  function clearWallpaper() {
    for (const p of [
      'background-image',
      'background-size',
      'background-position',
      'background-repeat',
      'background-attachment'
    ]) {
      document.body.style.removeProperty(p)
    }
  }

  /** 透明度 0~100 → 盖在壁纸上的底色不透明度（越小越淡，100 完全不盖） */
  function overlayFor(opacity) {
    const o = Math.min(100, Math.max(0, Number(opacity) || 100)) / 100
    return `rgba(${BG_RGB}, ${(1 - o).toFixed(3)})`
  }

  function paintWallpaper() {
    if (!activeSrc) {
      clearWallpaper()
      return
    }
    const overlay = overlayFor(settings.wallpaperOpacity)
    document.body.style.backgroundImage = `linear-gradient(${overlay}, ${overlay}), url("${activeSrc}")`
    document.body.style.backgroundSize = 'cover'
    document.body.style.backgroundPosition = 'center'
    document.body.style.backgroundRepeat = 'no-repeat'
    document.body.style.backgroundAttachment = 'fixed'
  }

  /** 按「壁纸亮度 × 透明度」判断底色深浅，切 .wallpaper-dark（直接压在壁纸上的字转亮色） */
  function applyInk() {
    if (imgLum == null) {
      root.classList.remove('wallpaper-dark')
      return
    }
    const o = Math.min(100, Math.max(0, Number(settings.wallpaperOpacity) || 100)) / 100
    const effective = imgLum * o + BG_LUM * (1 - o)
    root.classList.toggle('wallpaper-dark', effective < 0.5)
  }

  async function detectAndApply(src) {
    const token = detectToken
    imgLum = null
    applyInk()
    const lum = await detectBrightness(src)
    if (token !== detectToken) return // 期间换过壁纸，结果作废
    imgLum = lum
    applyInk()
  }

  async function applyWallpaper() {
    detectToken++
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }
    activeSrc = ''
    imgLum = null
    applyInk()

    if (!settings.wallpaper) {
      clearWallpaper()
      return
    }
    const resolved = await resolveWallpaper(settings.wallpaper)
    if (!resolved) {
      clearWallpaper()
      return
    }
    if (resolved.objectUrl) objectUrl = resolved.objectUrl
    activeSrc = resolved.src
    paintWallpaper()
    detectAndApply(resolved.src)
  }

  function applyOpacity() {
    paintWallpaper()
    applyInk()
  }

  onMounted(applyWallpaper)

  watch(() => settings.wallpaper, applyWallpaper)
  watch(() => settings.wallpaperOpacity, applyOpacity)
}
import { db } from '../db/schema'

/**
 * 壁纸素材（自选）：
 * - 预设壁纸：把图片放进 src/assets/wallpapers/ 目录即可自动出现，不用改代码。
 * - 本地上传：在「设置」里选一张图，存进浏览器 IndexedDB，不上传服务器。
 *
 * 壁纸 id 约定：
 *   ''                   默认（无壁纸）
 *   'preset:文件名'      预设壁纸
 *   'upload:数字id'      已上传壁纸（db.wallpapers 主键）
 */

const presetFiles = import.meta.glob('../assets/wallpapers/*.{jpg,jpeg,png,webp,gif,avif,svg}', {
  eager: true,
  import: 'default'
})

// 文件名 → 显示名；没配的用文件名（去掉扩展名）
const PRESET_NAMES = {
  'preset-mist.svg': '晨雾',
  'preset-dusk.svg': '暮色',
  'preset-meadow.svg': '青野'
}

// 预设的展示顺序（放进来但没列在这里的，按文件名排在后面）
const PRESET_ORDER = ['preset-mist.svg', 'preset-meadow.svg', 'preset-dusk.svg']

export function getPresets() {
  const rank = (file) => {
    const i = PRESET_ORDER.indexOf(file)
    return i === -1 ? PRESET_ORDER.length : i
  }
  return Object.keys(presetFiles)
    .map((path) => {
      const file = path.split('/').pop()
      return {
        id: `preset:${file}`,
        file,
        name: PRESET_NAMES[file] || file.replace(/\.[^.]+$/, ''),
        src: presetFiles[path],
        kind: 'preset'
      }
    })
    .sort((a, b) => rank(a.file) - rank(b.file) || a.file.localeCompare(b.file))
}

export async function getUploads() {
  try {
    const rows = await db.wallpapers.orderBy('createdAt').reverse().toArray()
    return rows.map((r) => ({ id: `upload:${r.id}`, name: r.name, blob: r.blob, kind: 'upload' }))
  } catch {
    return []
  }
}

export async function saveUpload(file) {
  if (!file) return null
  const createdAt = Date.now()
  const id = await db.wallpapers.add({ name: file.name, blob: file, createdAt })
  return { id: `upload:${id}`, name: file.name, blob: file, kind: 'upload' }
}

export async function removeUpload(wallpaperId) {
  const n = Number(String(wallpaperId).replace('upload:', ''))
  if (!Number.isFinite(n)) return
  try {
    await db.wallpapers.delete(n)
  } catch {
    /* 删不掉也不影响主流程 */
  }
}

/**
 * 把设置里的壁纸值解析成可用的 { src, name, objectUrl }。
 * upload 类型给出的是临时 ObjectURL，用完要 revoke（由调用方负责）。
 */
export async function resolveWallpaper(value) {
  if (!value) return null

  if (value.startsWith('preset:')) {
    const preset = getPresets().find((p) => p.id === value)
    return preset ? { src: preset.src, name: preset.name, objectUrl: null } : null
  }

  if (value.startsWith('upload:')) {
    const n = Number(value.slice('upload:'.length))
    if (!Number.isFinite(n)) return null
    const row = await db.wallpapers.get(n)
    if (!row?.blob) return null
    const url = URL.createObjectURL(row.blob)
    return { src: url, name: row.name, objectUrl: url }
  }

  return null
}
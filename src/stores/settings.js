import { defineStore } from 'pinia'
import { uid } from '../utils/id'

const STORAGE_KEY = 'tuoyan-tupu.settings'

const DEFAULTS = {
  deviceId: '',
  advanceMin: 0,
  snoozeMin: 20,
  notifyPermission: 'default',
  lastRange: '30d',
  // 外观
  wallpaper: '', // '' | 'preset:文件名' | 'upload:数字id'
  wallpaperOpacity: 100 // 0~100，越低壁纸越淡
}

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) }
  } catch {
    return { ...DEFAULTS }
  }
}

export const useSettingsStore = defineStore('settings', {
  state: () => {
    const state = read()
    if (!state.deviceId) state.deviceId = uid('dev_')
    return state
  },

  actions: {
    persist() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            deviceId: this.deviceId,
            advanceMin: this.advanceMin,
            snoozeMin: this.snoozeMin,
            notifyPermission: this.notifyPermission,
            lastRange: this.lastRange,
            wallpaper: this.wallpaper,
            wallpaperOpacity: this.wallpaperOpacity
          })
        )
      } catch {
        /* 隐私模式下写不进去就算了，不影响主流程 */
      }
    },

    set(key, value) {
      this[key] = value
      this.persist()
    }
  }
})
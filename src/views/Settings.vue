<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { db } from '../db/schema'
import { exportIcs } from '../services/exportData'
import { getPresets, getUploads, removeUpload, saveUpload } from '../services/wallpapers'
import { seedDemoData } from '../db/seed'
import { useReminderStore } from '../stores/reminders'
import { useSettingsStore } from '../stores/settings'
import { useTaskStore } from '../stores/tasks'

const settings = useSettingsStore()
const store = useTaskStore()
const reminders = useReminderStore()

const supported = typeof window !== 'undefined' && 'Notification' in window
const permission = ref(supported ? Notification.permission : 'unsupported')

// —— 外观：壁纸 ——
const presets = ref([])
const uploads = ref([])
const uploadUrls = reactive({}) // id -> objectUrl（只用于预览，离开页面时回收）
const fileInput = ref(null)

async function loadWallpapers() {
  presets.value = getPresets()
  uploads.value = await getUploads()
  for (const u of uploads.value) {
    if (u.blob && !uploadUrls[u.id]) uploadUrls[u.id] = URL.createObjectURL(u.blob)
  }
}

function uploadSrc(u) {
  return uploadUrls[u.id] || ''
}

function onPickWallpaper(id) {
  settings.set('wallpaper', id)
}

async function onUploadFile(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    ElMessage.info('请选择图片文件')
    return
  }
  if (file.size > 8 * 1024 * 1024) {
    ElMessage.info('图片不要超过 8MB')
    return
  }
  const saved = await saveUpload(file)
  if (!saved) return
  uploadUrls[saved.id] = URL.createObjectURL(saved.blob)
  uploads.value.unshift(saved)
  settings.set('wallpaper', saved.id)
  ElMessage.success('壁纸已保存并应用')
}

async function onRemoveUpload(u) {
  await removeUpload(u.id)
  if (settings.wallpaper === u.id) settings.set('wallpaper', '')
  if (uploadUrls[u.id]) {
    URL.revokeObjectURL(uploadUrls[u.id])
    delete uploadUrls[u.id]
  }
  uploads.value = uploads.value.filter((x) => x.id !== u.id)
}

function onOpacityInput(e) {
  settings.wallpaperOpacity = Number(e.target.value)
}

function onOpacityChange() {
  settings.persist()
}

onMounted(async () => {
  if (!store.ready) await store.load()
  if (supported) permission.value = Notification.permission
  await loadWallpapers()
})

onUnmounted(() => {
  for (const url of Object.values(uploadUrls)) URL.revokeObjectURL(url)
})

const permissionText = computed(() => {
  if (!supported) return '当前浏览器不支持系统通知'
  if (permission.value === 'granted') return '已允许，提醒会出现在系统通知里'
  if (permission.value === 'denied') return '已拒绝，提醒只在页面内以卡片出现'
  return '还没有设置，提醒默认在页面内出现'
})

const advanceOptions = [
  { v: 0, l: '到点提醒' },
  { v: 5, l: '提前 5 分钟' },
  { v: 10, l: '提前 10 分钟' },
  { v: 15, l: '提前 15 分钟' }
]

const snoozeOptions = [5, 10, 20, 30]

const streamText = computed(() => {
  if (reminders.streamStatus === 'open') return '已连接，到点会推送到这个页面'
  if (reminders.streamStatus === 'error') return '连接暂时断开，页面内扫描仍在工作'
  if (reminders.streamStatus === 'local') return '本地提醒：页面开着时，到点会弹出卡片'
  return '正在连接提醒通道…'
})

function previewReminder() {
  const task = store.open[0]
  if (!task) {
    ElMessage.info('先建一个任务，再预览提醒卡')
    return
  }
  reminders.push({ taskId: task.id, at: Date.now(), catchup: false, preview: true })
}

async function exportCalendar() {
  const list = store.open.filter((t) => t.plannedStart)
  if (!list.length) {
    ElMessage.info('还没有可以导出的任务')
    return
  }
  try {
    await exportIcs(
      list.map((t) => ({
        id: t.id,
        title: t.title,
        plannedStart: t.plannedStart,
        estimatedMin: t.estimatedMin
      }))
    )
    ElMessage.success('已导出 .ics，可以导进系统日历')
  } catch (err) {
    ElMessage.error(err?.message || '导出没有成功')
  }
}

async function askPermission() {
  if (!supported) {
    ElMessage.info('这台浏览器不支持系统通知，提醒会以页面卡片出现')
    return
  }
  try {
    const result = await Notification.requestPermission()
    permission.value = result
    settings.set('notifyPermission', result)
    if (result === 'granted') ElMessage.success('已允许，之后到点会弹系统通知')
    else ElMessage.info('没关系，提醒会以页面卡片的形式出现')
  } catch {
    ElMessage.info('这次没有拿到授权，提醒仍会在页面内出现')
  }
}

async function loadDemo() {
  try {
    await ElMessageBox.confirm(
      '会用一套演示数据替换现有任务和记录，原来的数据不会保留。',
      '载入演示数据',
      { confirmButtonText: '载入', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  const res = await seedDemoData()
  await store.load()
  ElMessage.success(`已载入 ${res.tasks} 个任务、${res.events} 条记录`)
}

async function clearData() {
  try {
    await ElMessageBox.confirm(
      '所有任务和行为记录都会被删除，且不能恢复。设置项会保留。',
      '清空全部数据',
      { confirmButtonText: '全部删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  await db.tasks.clear()
  await db.events.clear()
  await store.load()
  ElMessage.success('数据已清空')
}
</script>

<template>
  <div class="settings">
    <div class="page-head">
      <div>
        <h1>设置</h1>
        <p>提醒方式、默认时长，以及你的数据存在哪。</p>
      </div>
    </div>

    <section class="card panel">
      <h2 class="panel__title">提醒</h2>

      <div class="row">
        <div class="row__main">
          <p class="row__label">系统通知</p>
          <p class="row__desc">{{ permissionText }}</p>
        </div>
        <button class="btn btn--sm" type="button" data-test="btn-notify" @click="askPermission">
          {{ permission === 'granted' ? '已允许' : '开启通知' }}
        </button>
      </div>

      <div class="row">
        <div class="row__main">
          <p class="row__label">提醒通道</p>
          <p class="row__desc">{{ streamText }}</p>
        </div>
        <button class="btn btn--sm" type="button" data-test="btn-preview" @click="previewReminder">
          预览提醒卡
        </button>
      </div>

      <div class="row row--stack">
        <div class="row__main">
          <p class="row__label">默认提前量</p>
          <p class="row__desc">任务到点前多久提醒你</p>
        </div>
        <div class="quick-row">
          <button
            v-for="o in advanceOptions"
            :key="o.v"
            type="button"
            class="chip chip--sm"
            :class="{ 'is-active': settings.advanceMin === o.v }"
            @click="settings.set('advanceMin', o.v)"
          >
            {{ o.l }}
          </button>
        </div>
      </div>

      <div class="row row--stack">
        <div class="row__main">
          <p class="row__label">“稍后开始”的间隔</p>
          <p class="row__desc">选稍后时，下一次提醒往后推多久</p>
        </div>
        <div class="quick-row">
          <button
            v-for="m in snoozeOptions"
            :key="m"
            type="button"
            class="chip chip--sm"
            :class="{ 'is-active': settings.snoozeMin === m }"
            @click="settings.set('snoozeMin', m)"
          >
            {{ m }} 分钟
          </button>
        </div>
      </div>
    </section>

    <section class="card panel">
      <h2 class="panel__title">外观</h2>

      <div class="row row--stack">
        <div class="row__main">
          <p class="row__label">壁纸</p>
          <p class="row__desc">挑一张当页面背景；也可以从本地上传，图片只存在这台浏览器里。</p>
        </div>
        <div class="wall-grid">
          <button
            type="button"
            class="wall-item"
            :class="{ 'is-active': !settings.wallpaper }"
            data-test="wall-none"
            @click="onPickWallpaper('')"
          >
            <span class="wall-thumb wall-thumb--none">默认</span>
            <span class="wall-name">无壁纸</span>
          </button>

          <button
            v-for="(p, pi) in presets"
            :key="p.id"
            type="button"
            class="wall-item"
            :class="{ 'is-active': settings.wallpaper === p.id }"
            :data-test="'wall-preset-' + pi"
            @click="onPickWallpaper(p.id)"
          >
            <span class="wall-thumb" :style="{ backgroundImage: `url(${p.src})` }" />
            <span class="wall-name">{{ p.name }}</span>
          </button>

          <button
            v-for="u in uploads"
            :key="u.id"
            type="button"
            class="wall-item"
            :class="{ 'is-active': settings.wallpaper === u.id }"
            data-test="wall-upload"
            @click="onPickWallpaper(u.id)"
          >
            <span class="wall-thumb" :style="{ backgroundImage: `url(${uploadSrc(u)})` }" />
            <span class="wall-name">{{ u.name }}</span>
            <span
              class="wall-del"
              role="button"
              aria-label="删除这张壁纸"
              data-test="wall-del"
              @click.stop="onRemoveUpload(u)"
              >×</span
            >
          </button>

          <button
            type="button"
            class="wall-item wall-item--upload"
            data-test="btn-wall-upload"
            @click="fileInput?.click()"
          >
            <span class="wall-thumb wall-thumb--none">＋</span>
            <span class="wall-name">上传</span>
          </button>
          <input
            ref="fileInput"
            type="file"
            accept="image/*"
            class="visually-hidden"
            data-test="wall-file"
            @change="onUploadFile"
          />
        </div>
      </div>

      <div class="row row--stack">
        <div class="row__main">
          <p class="row__label">壁纸透明度</p>
          <p class="row__desc">
            当前 {{ settings.wallpaperOpacity }}%；调低会让壁纸更淡、文字更清楚。
          </p>
        </div>
        <input
          class="opacity-slider"
          type="range"
          min="0"
          max="100"
          step="1"
          :value="settings.wallpaperOpacity"
          data-test="wall-opacity"
          @input="onOpacityInput"
          @change="onOpacityChange"
        />
      </div>
    </section>

    <section class="card panel">
      <h2 class="panel__title">数据</h2>

      <div class="row">
        <div class="row__main">
          <p class="row__label">存储位置</p>
          <p class="row__desc">
            任务和事件都存在这台浏览器的 IndexedDB 里，不上传服务器。
          </p>
        </div>
        <span class="badge">本地</span>
      </div>

      <div class="row">
        <div class="row__main">
          <p class="row__label">设备标识</p>
          <p class="row__desc num">{{ settings.deviceId }}</p>
        </div>
      </div>

      <div class="row">
        <div class="row__main">
          <p class="row__label">导出日历</p>
          <p class="row__desc">把未完成任务的计划开始导出成 .ics，网络不稳时也能靠日历提醒。</p>
        </div>
        <button class="btn btn--sm" type="button" data-test="btn-ics" @click="exportCalendar">
          导出 .ics
        </button>
      </div>

      <div class="row">
        <div class="row__main">
          <p class="row__label">演示数据</p>
          <p class="row__desc">灌入约 50 个任务与对应行为记录，用来展示报告页；会覆盖现有数据。</p>
        </div>
        <button class="btn btn--sm" type="button" data-test="btn-demo" @click="loadDemo">
          载入
        </button>
      </div>

      <div class="row">
        <div class="row__main">
          <p class="row__label">清空数据</p>
          <p class="row__desc">删除全部任务与行为记录，用于重新开始或交作业前重置。</p>
        </div>
        <button class="btn btn--danger btn--sm" type="button" data-test="btn-clear" @click="clearData">
          清空
        </button>
      </div>
    </section>

    <section class="card panel panel--about">
      <p class="about__line">
        <strong>拖延图谱</strong> · v0.3.0
      </p>
      <p class="about__desc">
        先定计划，到点提醒，记录你真实开始的时间。报告页会把这些时间点变成能看懂的规律。
      </p>
    </section>
  </div>
</template>

<style scoped>
.panel {
  padding: 16px 18px;
  margin-bottom: 12px;
}

.panel__title {
  font-size: 13px;
  font-weight: 650;
  color: var(--c-ink-2);
  letter-spacing: 0.02em;
  margin-bottom: 6px;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px dashed var(--c-line);
}

.row:last-child {
  border-bottom: 0;
  padding-bottom: 2px;
}

.row--stack {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.row__main {
  min-width: 0;
}

.row__label {
  font-size: 14px;
  font-weight: 550;
}

.row__desc {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--c-ink-3);
  line-height: 1.6;
  word-break: break-all;
}

.chip--sm {
  height: 30px;
  padding: 0 11px;
  font-size: 12.5px;
}

/* ---------- 外观：壁纸 ---------- */

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.wall-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 10px;
  margin-top: 4px;
}

.wall-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.wall-item:hover {
  background: var(--c-surface-2);
}

.wall-item.is-active {
  border-color: var(--c-primary);
  background: var(--c-primary-soft);
}

.wall-thumb {
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 8px;
  background-color: var(--c-bg-deep);
  background-size: cover;
  background-position: center;
  border: 1px solid var(--c-line);
  display: grid;
  place-items: center;
}

.wall-thumb--none {
  background: var(--c-bg-deep);
  color: var(--c-ink-3);
  font-size: 12px;
}

.wall-name {
  max-width: 100%;
  font-size: 11px;
  color: var(--c-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wall-del {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(20, 24, 36, 0.55);
  color: #fff;
  font-size: 13px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.opacity-slider {
  width: 100%;
  height: 24px;
  margin: 0;
  accent-color: var(--c-primary);
  cursor: pointer;
}

.panel--about {
  background: var(--c-surface-2);
  border-style: dashed;
}

.about__line {
  font-size: 13px;
  color: var(--c-ink-2);
}

.about__desc {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--c-ink-3);
  line-height: 1.75;
}
</style>
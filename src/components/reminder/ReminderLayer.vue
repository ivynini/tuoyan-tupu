<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { DEFER_REASONS, TYPE_MAP } from '../../services/copy'
import { useReminderStore } from '../../stores/reminders'
import { useSettingsStore } from '../../stores/settings'
import { useTaskStore } from '../../stores/tasks'
import { useWarnStore } from '../../stores/warn'
import { fmtClock, fmtCountdown, fmtDuration, fmtSmart } from '../../utils/time'

const reminders = useReminderStore()
const tasks = useTaskStore()
const settings = useSettingsStore()
const warn = useWarnStore()
const router = useRouter()

const showReasons = ref(false)
const reason = ref('')
const customText = ref('')
const customInput = ref(null)
const saving = ref(false)
const nextAt = ref(0)

const current = computed(() => reminders.current)
const task = computed(() => (current.value ? tasks.byId(current.value.taskId) : null))
const typeMeta = computed(() => TYPE_MAP[task.value?.type] || TYPE_MAP.homework)

const isCustom = computed(() => reason.value === 'r10')
const canConfirm = computed(
  () => !!reason.value && (!isCustom.value || customText.value.trim().length > 0)
)

watch(current, () => {
  showReasons.value = false
  reason.value = ''
  customText.value = ''
  saving.value = false
})

function openReasons() {
  reason.value = ''
  customText.value = ''
  nextAt.value = Date.now() + settings.snoozeMin * 60000
  showReasons.value = true
}

function pickReason(id) {
  reason.value = id
  if (id !== 'r10') {
    customText.value = ''
    return
  }
  nextTick(() => customInput.value?.focus?.())
}

async function startNow() {
  if (!task.value) {
    reminders.shift()
    return
  }
  const id = task.value.id
  await tasks.start(id, 'reminder')
  reminders.shift()
  try {
    await router.push({ name: 'detail', params: { id } })
  } catch {
    // 详情页是按需加载的 chunk；页面开太久、chunk 被新 build 换掉时会失败
    ElMessage.info('任务页没打开，刷新一下页面再试')
    return
  }
  ElMessage.success('开始计时')
}

async function confirmSnooze() {
  if (!canConfirm.value || !task.value) return
  saving.value = true
  const taskId = task.value.id
  const title = task.value.title
  try {
    const custom = isCustom.value ? customText.value.trim().slice(0, 30) : ''
    const res = await tasks.snooze(taskId, reason.value, settings.snoozeMin, custom)
    if (res) ElMessage.success(`好的，${fmtClock(res.nextRemindAt)} 再提醒你`)
    reminders.shift()
    // 仍然选择延后：弹一条「拖延的代价」，让他再想一下
    warn.warn(taskId, title)
  } finally {
    saving.value = false
  }
}

function dismiss() {
  reminders.shift()
}
</script>

<template>
  <div v-if="reminders.pendingCount" class="reminder-root">
    <button
      v-if="reminders.collapsed"
      type="button"
      class="reminder-pill"
      @click="reminders.expand()"
    >
      <span class="reminder-pill__dot" />
      {{ reminders.pendingCount }} 条提醒在等你
    </button>

    <div v-else class="reminder-card" role="dialog" aria-live="polite" aria-label="到点提醒">
      <div class="rc-head">
        <span v-if="current?.catchup" class="badge badge--accent">补发</span>
        <span v-else class="badge badge--primary">到点</span>
        <span class="rc-head__title">{{ current?.preview ? '提醒卡预览' : '该开始了' }}</span>
        <button type="button" class="rc-close" aria-label="收起提醒" @click="reminders.collapse()">
          ×
        </button>
      </div>

      <template v-if="task">
        <p class="rc-task" data-test="reminder-task">{{ task.title }}</p>

        <p class="rc-meta">
          <span class="rc-type" :style="{ color: typeMeta.color, background: typeMeta.soft }">
            {{ typeMeta.label }}
          </span>
          <span>{{ fmtClock(current.at) }} 计划开始</span>
          <span class="rc-dot">·</span>
          <span>预计 {{ fmtDuration(task.estimatedMin) }}</span>
          <span class="rc-dot">·</span>
          <span>{{ fmtCountdown(task.deadline) }}</span>
        </p>

        <p v-if="current?.catchup" class="rc-note">
          这条是 {{ fmtSmart(current.at) }} 的提醒，当时页面没有打开。
        </p>

        <div v-if="!showReasons" class="rc-actions">
          <button
            type="button"
            class="btn btn--primary rc-btn"
            data-test="reminder-start"
            @click="startNow"
          >
            立即开始
          </button>
          <button
            type="button"
            class="btn rc-btn"
            data-test="reminder-snooze"
            @click="openReasons"
          >
            稍后开始
          </button>
        </div>

        <div v-else class="rc-reasons">
          <p class="rc-hint">哪一个最接近刚才的情况？选一个，或者自己写一句。</p>

          <div class="reason-grid">
            <button
              v-for="r in DEFER_REASONS"
              :key="r.id"
              type="button"
              class="chip reason-chip"
              :class="{ 'is-active': reason === r.id }"
              :title="r.full"
              :data-test="'reason-' + r.id"
              @click="pickReason(r.id)"
            >
              {{ r.label }}
            </button>
          </div>

          <div v-if="isCustom" class="rc-custom">
            <input
              ref="customInput"
              v-model="customText"
              type="text"
              class="rc-input"
              maxlength="30"
              placeholder="写一句最贴近的，比如：在等老师回复"
              data-test="reason-custom"
              @keydown.enter.prevent="confirmSnooze"
            />
            <span class="rc-count num">{{ customText.length }}/30</span>
          </div>

          <p class="rc-next">下一次提醒：{{ fmtClock(nextAt) }}（{{ settings.snoozeMin }} 分钟后）</p>

          <div class="rc-actions">
            <button type="button" class="btn btn--ghost" @click="showReasons = false">
              再想想
            </button>
            <button
              type="button"
              class="btn btn--primary"
              :disabled="!canConfirm || saving"
              data-test="reminder-confirm-snooze"
              @click="confirmSnooze"
            >
              确认顺延
            </button>
          </div>
        </div>
      </template>

      <template v-else>
        <p class="rc-task">这个任务已经不在了</p>
        <p class="rc-note">可能刚被删除或已经处理过。</p>
        <div class="rc-actions">
          <button type="button" class="btn btn--primary rc-btn" @click="dismiss">知道了</button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.reminder-root {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 60;
  width: 372px;
  max-width: calc(100vw - 32px);
}

.reminder-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  padding: 10px 16px;
  border-radius: 999px;
  background: var(--c-surface);
  border: 1px solid var(--c-line);
  box-shadow: var(--shadow-2);
  font-size: 13px;
  color: var(--c-ink-2);
}

.reminder-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--c-primary);
  box-shadow: 0 0 0 4px rgba(91, 108, 255, 0.16);
}

.reminder-card {
  background: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  box-shadow: 0 18px 50px rgba(29, 35, 49, 0.18);
  padding: 16px 18px 18px;
  animation: rc-in 0.22s ease-out;
}

@keyframes rc-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.rc-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rc-head__title {
  font-size: 13px;
  font-weight: 650;
  color: var(--c-ink-2);
}

.rc-close {
  margin-left: auto;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  color: var(--c-ink-3);
  font-size: 18px;
  line-height: 1;
  display: grid;
  place-items: center;
}

.rc-close:hover {
  background: var(--c-bg-deep);
  color: var(--c-ink);
}

.rc-task {
  margin-top: 10px;
  font-size: 17px;
  font-weight: 650;
  line-height: 1.45;
}

.rc-meta {
  margin-top: 8px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--c-ink-3);
}

.rc-type {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.rc-dot {
  opacity: 0.5;
}

.rc-note {
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--c-ink-3);
  background: var(--c-surface-2);
  border-radius: 8px;
  padding: 7px 10px;
  line-height: 1.6;
}

.rc-actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}

.rc-btn {
  flex: 1;
}

.rc-reasons {
  margin-top: 14px;
  border-top: 1px dashed var(--c-line);
  padding-top: 12px;
}

.rc-hint {
  font-size: 12.5px;
  color: var(--c-ink-2);
  margin-bottom: 10px;
}

.reason-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.reason-chip {
  height: auto;
  min-height: 34px;
  padding: 6px 8px;
  font-size: 11.5px;
  border-radius: 9px;
  line-height: 1.35;
  text-align: center;
  justify-content: center;
}

.rc-next {
  margin-top: 10px;
  font-size: 11.5px;
  color: var(--c-ink-3);
}

.rc-custom {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.rc-input {
  flex: 1;
  min-width: 0;
  height: 38px;
  padding: 0 11px;
  border: 1px solid var(--c-line-strong);
  border-radius: 10px;
  background: var(--c-surface);
  font-size: 13px;
  color: var(--c-ink);
}

.rc-input::placeholder {
  color: var(--c-ink-3);
}

.rc-input:focus {
  outline: none;
  border-color: var(--c-primary);
  box-shadow: 0 0 0 3px rgba(91, 108, 255, 0.12);
}

.rc-count {
  flex: none;
  font-size: 11px;
  color: var(--c-ink-3);
}

@media (max-width: 767px) {
  .reminder-root {
    left: 10px;
    right: 10px;
    bottom: calc(72px + var(--safe-b));
    width: auto;
    max-width: none;
  }

  .reminder-card {
    padding: 14px 15px 16px;
    border-radius: 20px;
  }

  .rc-task {
    font-size: 16px;
  }
}
</style>
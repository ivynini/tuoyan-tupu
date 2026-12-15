<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import EmptyState from '../components/ui/EmptyState.vue'
import TaskForm from '../components/task/TaskForm.vue'
import TimerPanel from '../components/task/TimerPanel.vue'
import { RATINGS, STATUS_META, TYPE_MAP } from '../services/copy'
import { listEvents } from '../services/events'
import { useTaskStore } from '../stores/tasks'
import { fmtClock, fmtDuration, fmtSmart } from '../utils/time'

const route = useRoute()
const router = useRouter()
const store = useTaskStore()

const editing = ref(false)
const submitting = ref(false)
const eventCount = ref(0)
const showFinish = ref(false)
const completion = ref(100)

const task = computed(() => store.byId(String(route.params.id)))

const typeMeta = computed(() => TYPE_MAP[task.value?.type] || TYPE_MAP.homework)
const statusMeta = computed(() => STATUS_META[task.value?.status] || STATUS_META.planned)

const isOpen = computed(() =>
  task.value ? ['planned', 'running', 'paused'].includes(task.value.status) : false
)

const isDropped = computed(() => task.value?.status === 'dropped')
const isPartial = computed(
  () => task.value?.status === 'done' && (task.value?.completion ?? 0) < 100
)
const canReactivate = computed(() => isDropped.value || isPartial.value)
const badgeClass = computed(() =>
  isPartial.value ? 'badge--warn' : 'badge--' + statusMeta.value.tone
)
const badgeText = computed(() =>
  isPartial.value ? `完成 ${task.value.completion}%` : statusMeta.value.label
)

const canStart = computed(() => task.value && !task.value.actualStart && isOpen.value)

const showTimer = computed(
  () => task.value && (task.value.status === 'running' || task.value.status === 'paused')
)

async function refreshEvents() {
  if (!task.value) {
    eventCount.value = 0
    return
  }
  try {
    eventCount.value = (await listEvents(task.value.id)).length
  } catch {
    eventCount.value = 0
  }
}

onMounted(async () => {
  if (!store.ready) await store.load()
  await refreshEvents()
})

watch(() => task.value?.id, refreshEvents)

async function startNow() {
  const before = task.value.actualStart
  await store.start(task.value.id, 'detail')
  if (!before) ElMessage.success(`已记录：${fmtClock(Date.now())} 开始`)
  await refreshEvents()
}

function openFinish() {
  completion.value = 100
  showFinish.value = true
}

async function confirmFinish() {
  await store.finish(task.value.id, completion.value)
  showFinish.value = false
  ElMessage.success('已记录这次收工')
  await refreshEvents()
}

async function dropTask() {
  try {
    await ElMessageBox.confirm(
      '把它先放下不会消失，会存到「未完成」里，之后还能重启。',
      '先不做了',
      { confirmButtonText: '先放下', cancelButtonText: '再看看', type: 'info' }
    )
  } catch {
    return
  }
  await store.drop(task.value.id)
  ElMessage.info('已放到一旁，可以在「未完成」里重启')
}

async function restartTask() {
  await store.reactivate(task.value.id)
  ElMessage.success('已重新放回未完成')
  await refreshEvents()
}

async function markDone() {
  await store.markDone(task.value.id)
  ElMessage.success('已标为完成')
  await refreshEvents()
}

async function removeTask() {
  try {
    await ElMessageBox.confirm('任务和它的全部记录都会一起删除，不能恢复。', '删除任务', {
      confirmButtonText: '删除',
      cancelButtonText: '保留',
      type: 'warning'
    })
  } catch {
    return
  }
  await store.remove(task.value.id)
  ElMessage.success('已删除')
  router.replace({ name: 'list' })
}

async function saveEdit(payload) {
  submitting.value = true
  try {
    await store.patch(task.value.id, payload)
    editing.value = false
    ElMessage.success('已保存')
  } finally {
    submitting.value = false
  }
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.replace({ name: 'list' })
}
</script>

<template>
  <div v-if="!store.ready" class="detail-loading muted">正在打开…</div>

  <EmptyState
    v-else-if="!task"
    title="没找到这个任务"
    desc="它可能已经被删除了。"
  >
    <template #action>
      <button class="btn" type="button" @click="router.replace({ name: 'list' })">回到任务列表</button>
    </template>
  </EmptyState>

  <div v-else class="detail">
    <div class="detail__topbar">
      <button class="btn btn--ghost detail__back" type="button" data-test="btn-back" @click="goBack">← 返回</button>
      <span class="badge" :class="badgeClass" data-test="detail-status">{{ badgeText }}</span>
    </div>

    <template v-if="!editing">
      <header class="detail__head">
        <span class="detail__type" :style="{ color: typeMeta.color, background: typeMeta.soft }">
          <i class="type-dot" />{{ typeMeta.label }}
        </span>
        <h1 data-test="detail-title">{{ task.title }}</h1>
        <p class="detail__sub">
          计划 <strong>{{ fmtSmart(task.plannedStart) }}</strong> 开始 · 截止
          <strong>{{ fmtSmart(task.deadline) }}</strong>
        </p>
      </header>

      <section class="card panel">
        <h2 class="panel__title">时间</h2>
        <dl class="kv">
          <div class="kv__row">
            <dt>计划开始</dt>
            <dd class="num">{{ fmtSmart(task.plannedStart) }}</dd>
          </div>
          <div class="kv__row">
            <dt>截止时间</dt>
            <dd class="num">{{ fmtSmart(task.deadline) }}</dd>
          </div>
          <div class="kv__row">
            <dt>实际开始</dt>
            <dd class="num" :class="{ 'is-empty': !task.actualStart }">
              {{ task.actualStart ? fmtSmart(task.actualStart) : '还没开始' }}
            </dd>
          </div>
          <div class="kv__row">
            <dt>完成时间</dt>
            <dd class="num" :class="{ 'is-empty': !task.actualEnd }">
              {{ task.actualEnd ? fmtSmart(task.actualEnd) : '—' }}
            </dd>
          </div>
          <div class="kv__row">
            <dt>预计用时</dt>
            <dd class="num">{{ fmtDuration(task.estimatedMin) }}</dd>
          </div>
          <div class="kv__row">
            <dt>完成度</dt>
            <dd class="num">
              {{ task.status === 'done' || task.status === 'dropped' ? (task.completion || 0) + '%' : '—' }}
            </dd>
          </div>
        </dl>
      </section>

      <TimerPanel v-if="showTimer" :task="task" @finish="openFinish" />

      <section class="card panel">
        <h2 class="panel__title">开始前的自评</h2>
        <ul class="ratings">
          <li v-for="r in RATINGS" :key="r.key" class="ratings__row">
            <span class="ratings__label">{{ r.label }}</span>
            <span class="ratings__bar" aria-hidden="true">
              <i
                v-for="n in 5"
                :key="n"
                class="ratings__seg"
                :class="{ 'is-on': n <= task[r.key] }"
              />
            </span>
            <span class="ratings__value num">{{ task[r.key] }}/5</span>
          </li>
        </ul>
      </section>

      <section class="card panel panel--muted">
        <h2 class="panel__title">行为记录</h2>
        <p class="panel__text">
          这个任务已经留下 <strong class="num">{{ eventCount }}</strong> 条行为记录。
          报告页的每个指标都由这些时间点推导，不会单独存“拖延时长”。
        </p>
      </section>

      <div class="detail__actions">
        <button v-if="canStart" class="btn btn--primary" type="button" data-test="btn-start" @click="startNow">
          现在开始
        </button>
        <button
          v-if="canReactivate"
          class="btn btn--primary"
          type="button"
          data-test="btn-restart"
          @click="restartTask"
        >
          {{ isPartial ? '继续做' : '重启任务' }}
        </button>
        <button
          v-if="isDropped"
          class="btn"
          type="button"
          data-test="btn-markdone"
          @click="markDone"
        >
          标为完成
        </button>
        <button
          v-if="isPartial"
          class="btn"
          type="button"
          data-test="btn-finish-again"
          @click="openFinish"
        >
          补一次收工
        </button>
        <button v-if="isOpen" class="btn" type="button" data-test="btn-edit" @click="editing = true">编辑</button>
        <button v-if="isOpen" class="btn btn--ghost" type="button" data-test="btn-drop" @click="dropTask">先不做了</button>
        <button class="btn btn--danger" type="button" @click="removeTask">删除</button>
      </div>
    </template>

    <template v-else>
      <div class="page-head">
        <div>
          <h1>编辑任务</h1>
          <p>改完保存，历史记录不会丢。</p>
        </div>
      </div>
      <TaskForm
        :initial="task"
        mode="edit"
        :submitting="submitting"
        @submit="saveEdit"
        @cancel="editing = false"
      />
    </template>

    <el-dialog v-model="showFinish" title="这次做到哪一步？" width="360px" align-center>
      <p class="dialog-hint">按实际完成度选一个，报告里会一起看。</p>
      <div class="completion-chips">
        <button
          v-for="opt in [
            { v: 25, l: '少量' },
            { v: 50, l: '一半' },
            { v: 75, l: '大部分' },
            { v: 100, l: '全部完成' }
          ]"
          :key="opt.v"
          type="button"
          class="chip"
          :class="{ 'is-active': completion === opt.v }"
          @click="completion = opt.v"
        >
          {{ opt.l }} · {{ opt.v }}%
        </button>
      </div>
      <template #footer>
        <button class="btn btn--ghost" type="button" @click="showFinish = false">取消</button>
        <button class="btn btn--primary" type="button" @click="confirmFinish">记录收工</button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.detail-loading {
  padding: 40px 0;
  text-align: center;
  font-size: 13px;
}

.detail__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.detail__back {
  height: 44px;
  padding: 0 18px;
  font-size: 15px;
  font-weight: 600;
  border-radius: 12px;
  background: #fff;
}

.detail__head {
  margin-bottom: 16px;
}

.detail__type {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
}

.detail__head h1 {
  margin-top: 10px;
  font-size: 23px;
  line-height: 1.4;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.detail__sub {
  margin-top: 8px;
  font-size: 13px;
  color: var(--c-ink-3);
}

.detail__sub strong {
  color: var(--c-ink-2);
  font-weight: 600;
}

.panel {
  padding: 16px 18px;
  margin-bottom: 12px;
}

.panel--muted {
  background: var(--c-surface-2);
}

.panel__title {
  font-size: 13px;
  font-weight: 650;
  color: var(--c-ink-2);
  letter-spacing: 0.02em;
  margin-bottom: 12px;
}

.panel__text {
  font-size: 13px;
  color: var(--c-ink-2);
  line-height: 1.75;
}

.panel__text strong {
  color: var(--c-primary);
}

.kv {
  margin: 0;
  display: flex;
  flex-direction: column;
}

.kv__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  border-bottom: 1px dashed var(--c-line);
}

.kv__row:last-child {
  border-bottom: 0;
}

.kv__row dt {
  font-size: 13px;
  color: var(--c-ink-3);
}

.kv__row dd {
  margin: 0;
  font-size: 13.5px;
  color: var(--c-ink);
  text-align: right;
}

.kv__row dd.is-empty {
  color: var(--c-ink-3);
}

.ratings {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ratings__row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ratings__label {
  width: 34px;
  font-size: 12.5px;
  color: var(--c-ink-3);
}

.ratings__bar {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
}

.ratings__seg {
  height: 7px;
  border-radius: 4px;
  background: var(--c-bg-deep);
}

.ratings__seg.is-on {
  background: linear-gradient(90deg, #8f9bff, var(--c-primary));
}

.ratings__value {
  width: 30px;
  text-align: right;
  font-size: 12px;
  color: var(--c-ink-3);
}

.detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}

.detail__actions .btn:first-child {
  min-width: 132px;
}

.dialog-hint {
  font-size: 13px;
  color: var(--c-ink-3);
  margin-bottom: 14px;
}

.completion-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 767px) {
  .detail__head h1 {
    font-size: 20px;
  }

  .detail__actions {
    position: sticky;
    bottom: calc(70px + var(--safe-b));
    background: linear-gradient(to top, var(--c-bg) 72%, rgba(244, 246, 251, 0));
    padding: 12px 0 4px;
  }

  .detail__actions .btn {
    flex: 1;
  }
}
</style>
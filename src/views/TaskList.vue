<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import EmptyState from '../components/ui/EmptyState.vue'
import TaskCard from '../components/task/TaskCard.vue'
import { isFinished } from '../db/schema'
import { greeting } from '../services/copy'
import { rankToday } from '../services/ranking'
import { useTaskStore } from '../stores/tasks'
import { DAY, isToday, startOfDay } from '../utils/time'

const store = useTaskStore()
const router = useRouter()

const tab = ref('today')
const now = ref(Date.now())

onMounted(() => {
  if (!store.ready) store.load()
})

const tabs = [
  { key: 'today', label: '今天' },
  { key: 'active', label: '未完成' },
  { key: 'done', label: '已完成' }
]

const todayList = computed(() => {
  const dayStart = startOfDay(now.value)
  const dayEnd = dayStart + DAY
  return store.items
    .filter((t) => t.status !== 'dropped' && !isFinished(t))
    .filter((t) => {
      if (t.status === 'running' || t.status === 'paused') return true
      const ps = t.plannedStart ?? dayStart
      const dl = t.deadline ?? ps
      return ps < dayEnd && dl > dayStart
    })
    .sort((a, b) => (a.plannedStart ?? 0) - (b.plannedStart ?? 0))
})

/** 未完成：没开始的、正在做的、搁置的、只做了百分之多少的，都在这 */
const activeList = computed(() =>
  store.items
    .filter((t) => !isFinished(t))
    .sort((a, b) => (a.plannedStart ?? 0) - (b.plannedStart ?? 0))
)

/** 已完成：只有收工时选了 100% 的 */
const doneList = computed(() =>
  store.items
    .filter(isFinished)
    .sort((a, b) => (b.actualEnd ?? b.updatedAt ?? 0) - (a.actualEnd ?? a.updatedAt ?? 0))
)

const top3 = computed(() =>
  todayList.value.length ? rankToday(todayList.value, now.value, 3) : []
)

const topIds = computed(() => new Set(top3.value.map((x) => x.task.id)))

const currentList = computed(() => {
  if (tab.value === 'active') return activeList.value
  if (tab.value === 'done') return doneList.value
  return todayList.value
})

const restList = computed(() => {
  if (tab.value !== 'today') return currentList.value
  return currentList.value.filter((t) => !topIds.value.has(t.id))
})

const doneToday = computed(
  () => store.items.filter((t) => isFinished(t) && isToday(t.actualEnd, now.value)).length
)

const emptyAll = computed(() => store.ready && store.items.length === 0)
const showTop = computed(() => tab.value === 'today' && top3.value.length > 0)

function open(task) {
  router.push({ name: 'detail', params: { id: task.id } })
}

function goNew() {
  router.push({ name: 'new' })
}

async function restartTask(task) {
  await store.reactivate(task.id)
  ElMessage.success('已重新放回未完成')
}

async function markDone(task) {
  await store.markDone(task.id)
  ElMessage.success('已标为完成')
}
</script>

<template>
  <div class="list-page">
    <header class="page-head">
      <div>
        <h1>{{ greeting() }}，先启动哪一件？</h1>
        <p>
          {{ activeList.length }} 件未完成<template v-if="doneToday"> · 今天完成 {{ doneToday }} 件</template>
        </p>
      </div>
      <button class="btn btn--primary new-btn" type="button" @click="goNew">
        <span class="plus">+</span> 新建任务
      </button>
    </header>

    <EmptyState
      v-if="emptyAll"
      title="还没有任务"
      desc="建一个任务，给它定一个“计划开始”。到点我们会提醒你，然后对比你实际开始的时间。"
    >
      <template #action>
        <button class="btn btn--primary" type="button" data-test="empty-new" @click="goNew">
          建第一个任务
        </button>
      </template>
    </EmptyState>

    <template v-else>
      <section v-if="showTop" class="section">
        <div class="section__head">
          <h2 class="section__title">今天最该启动</h2>
          <span class="section__desc">按截止临近、难度和你的历史排队</span>
        </div>

        <div class="stack" data-test="top-list">
          <TaskCard
            v-for="(item, i) in top3"
            :key="item.task.id"
            :task="item.task"
            :reasons="item.reasons"
            :rank="i + 1"
            @open="open"
            @restart="restartTask"
            @mark-done="markDone"
          />
        </div>
      </section>

      <section class="section">
        <div class="list-toolbar">
          <div class="seg" role="tablist" aria-label="任务分组">
            <button
              v-for="t in tabs"
              :key="t.key"
              type="button"
              class="seg__item"
              :class="{ 'is-active': tab === t.key }"
              role="tab"
              :aria-selected="tab === t.key"
              :data-test="'tab-' + t.key"
              @click="tab = t.key"
            >
              {{ t.label }}
            </button>
          </div>
          <span class="list-count num">{{ currentList.length }} 件</span>
        </div>

        <div v-if="restList.length" class="stack" data-test="task-list">
          <TaskCard
            v-for="task in restList"
            :key="task.id"
            :task="task"
            @open="open"
            @restart="restartTask"
            @mark-done="markDone"
          />
        </div>

        <p v-else-if="tab === 'today'" class="list-hint">
          今天要启动的都列在上面了，挑一件开始就行。
        </p>

        <EmptyState
          v-else-if="tab === 'active'"
          title="现在没有未完成的任务"
          desc="都处理完了，或者还没有新建。搁置和只做了一部分的任务也会留在这里。"
        >
          <template #action>
            <button class="btn" type="button" @click="goNew">新建任务</button>
          </template>
        </EmptyState>

        <EmptyState
          v-else-if="tab === 'done'"
          title="完成的任务会出现在这里"
          desc="收工后可以回来看当时的估时准不准。"
        />

        <EmptyState
          v-else-if="!top3.length"
          title="今天没有需要启动的任务"
          desc="可以新建一件，或者去「未完成」看看后面几天的安排。"
        />
      </section>
    </template>
  </div>
</template>

<style scoped>
.new-btn .plus {
  font-size: 16px;
  line-height: 1;
  margin-top: -1px;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.list-count {
  font-size: 12px;
  color: var(--c-ink-3);
}

.list-hint {
  padding: 14px 4px;
  text-align: center;
  font-size: 12.5px;
  color: var(--c-ink-3);
}

@media (max-width: 767px) {
  .new-btn {
    display: none;
  }
}
</style>
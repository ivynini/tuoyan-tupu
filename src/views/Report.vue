<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { db } from '../db/schema'
import { seedDemoData } from '../db/seed'
import { buildInsights, buildReport, describeDelay } from '../services/metrics'
import { exportCsv, exportJson } from '../services/exportData'
import { computeTiming } from '../services/timer'
import { groupEventsByTask } from '../services/reminderScheduler'
import { TYPE_MAP } from '../services/copy'
import { useTaskStore } from '../stores/tasks'
import * as opt from '../services/chartOptions'
import ChartBox from '../components/report/ChartBox.vue'
import MetricCard from '../components/report/MetricCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'

const store = useTaskStore()
const router = useRouter()

const events = ref([])
const range = ref('30d')
const heatType = ref('homework')
const seeding = ref(false)

const ranges = [
  { v: '7d', l: '近 7 天' },
  { v: '30d', l: '近 30 天' },
  { v: 'all', l: '全部' }
]

async function loadEvents() {
  events.value = await db.events.toArray()
}

onMounted(async () => {
  if (!store.ready) await store.load()
  await loadEvents()
})

watch(
  () => store.items,
  loadEvents,
  { deep: true }
)

const report = computed(() =>
  buildReport({ tasks: store.items, events: events.value, range: range.value })
)

const insights = computed(() => buildInsights(report.value))

const netByTask = computed(() => {
  const byTask = groupEventsByTask(events.value)
  const map = {}
  for (const t of store.items) {
    map[t.id] = computeTiming(t, byTask.get(t.id) || [], Date.now()).net
  }
  return map
})

const heatCells = computed(() => report.value.situations.cellsByType[heatType.value] || [])
const heatMax = computed(() => Math.max(0, ...heatCells.value.map((c) => c.avg)))

const charts = computed(() => {
  const r = report.value
  return {
    ring: opt.startupRing({
      rate: r.startup.value,
      onTime: r.startup.onTime,
      late: r.startup.total - r.startup.onTime
    }),
    trend: opt.trendLine({ trend: r.startup.trend }),
    hist: opt.histogram({ bins: r.duration.histogram.bins, p50: r.duration.p50 }),
    box: opt.box({ stats: r.duration.box }),
    scatter: opt.scatter({ points: r.estimate.points }),
    reasons: opt.reasonBars({ items: r.reasons.byReason }),
    stack: opt.reasonStack({ byType: r.reasons.byType }),
    heat: opt.heatmap({ cells: heatCells.value, max: heatMax.value }),
    funnel: opt.funnel({ stages: r.response.stages })
  }
})

const startupText = computed(() =>
  report.value.startup.value == null ? '—' : String(Math.round(report.value.startup.value * 100))
)

const startupSub = computed(() => {
  const s = report.value.startup
  const parts = [`${s.onTime} / ${s.total} 件在计划时间或更早开始`]
  if (report.value.unstartedCount) parts.push(`另有 ${report.value.unstartedCount} 件还没开始`)
  return parts.join('，')
})

const estimateText = computed(() => {
  const e = report.value.estimate
  if (e.mean == null) return '—'
  const pct = Math.round(e.mean * 100)
  return pct > 0 ? `+${pct}` : `${pct}`
})

const estimateSub = computed(() => {
  const e = report.value.estimate
  if (e.median == null) return ''
  const median = Math.round(e.median * 100)
  return `平均偏差 · 中位数 ${median > 0 ? '+' : ''}${median}% · ${e.count} 件已完成`
})

const responseText = computed(() =>
  report.value.response.rate == null ? '—' : String(Math.round(report.value.response.rate * 100))
)

const responseSub = computed(() => {
  const r = report.value.response
  if (!r.reminded) return ''
  return `${r.responded} / ${r.reminded} 次提醒在 30 分钟内开始`
})

const typeLabel = (type) => TYPE_MAP[type]?.label || type

async function doSeed() {
  try {
    await ElMessageBox.confirm(
      '会用一套演示数据替换现有任务和记录，原来的数据不会保留。',
      '载入演示数据',
      { confirmButtonText: '载入', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  seeding.value = true
  try {
    const res = await seedDemoData()
    await store.load()
    await loadEvents()
    ElMessage.success(`已载入 ${res.tasks} 个任务、${res.events} 条记录`)
  } finally {
    seeding.value = false
  }
}

async function doExport(kind) {
  try {
    if (kind === 'json') await exportJson(store.items, events.value)
    else await exportCsv(store.items, netByTask.value)
    ElMessage.success('已开始下载')
  } catch (err) {
    ElMessage.error(err?.message || '导出没有成功')
  }
}
</script>

<template>
  <div class="report">
    <div class="page-head">
      <div>
        <h1>报告</h1>
        <p>把「计划开始」和「实际开始」的差，变成能看懂的规律。</p>
      </div>
      <div class="range" role="tablist" aria-label="统计范围">
        <button
          v-for="r in ranges"
          :key="r.v"
          type="button"
          class="range__item"
          :class="{ 'is-active': range === r.v }"
          :data-test="'range-' + r.v"
          @click="range = r.v"
        >
          {{ r.l }}
        </button>
      </div>
    </div>

    <div class="report-bar card">
      <div class="report-bar__stats">
        <span><b class="num">{{ report.taskCount }}</b> 个任务</span>
        <span class="report-bar__dot">·</span>
        <span><b class="num">{{ report.startedCount }}</b> 个已开始</span>
        <span class="report-bar__dot">·</span>
        <span><b class="num">{{ report.completedCount }}</b> 个完成</span>
      </div>
      <div class="report-bar__actions">
        <button class="btn btn--sm" type="button" data-test="export-json" @click="doExport('json')">
          导出 JSON
        </button>
        <button class="btn btn--sm" type="button" data-test="export-csv" @click="doExport('csv')">
          导出 CSV
        </button>
      </div>
    </div>

    <section v-if="!report.taskCount" class="card report-empty">
      <EmptyState
        title="这段时间还没有任务"
        desc="先记几个任务，报告会自动长出来；也可以直接载入一套演示数据看看效果。"
      >
        <template #action>
          <button class="btn btn--primary" type="button" data-test="btn-seed" :disabled="seeding" @click="doSeed">
            载入演示数据
          </button>
          <button class="btn" type="button" @click="router.push('/task/new')">新建任务</button>
        </template>
      </EmptyState>
    </section>

    <div v-else class="report-grid">
      <MetricCard
        index="01"
        title="按时启动率"
        tag="自动"
        :value="startupText"
        unit="%"
        :sub="startupSub"
        :locked="report.startup.locked"
        :need="report.startup.need"
        note="口径：分母是「已经开始的任务」；一直没开始的单独列出来，不计入这个比例，避免数字被美化。"
      >
        <ChartBox :option="charts.ring" :height="168" />
        <p class="chart-cap">近几段的走势</p>
        <ChartBox :option="charts.trend" :height="104" />
      </MetricCard>

      <MetricCard
        index="02"
        title="拖延时长 P50 / P90"
        tag="自动"
        :value="report.duration.p50 == null ? '—' : describeDelay(report.duration.p50)"
        :sub="report.duration.p90 == null ? '' : `中位数 · 90 分位：${describeDelay(report.duration.p90)} · ${report.duration.count} 件样本`"
        :locked="report.duration.locked"
        :need="report.duration.need"
        note="实际开始减计划开始，正数是晚、负数是早；负数保留下来，才能看出哪些任务你是提前动手的。"
      >
        <ChartBox :option="charts.hist" :height="150" />
        <p class="chart-cap">四分位形态（绿线是「准时」）</p>
        <ChartBox :option="charts.box" :height="92" />
      </MetricCard>

      <MetricCard
        index="03"
        title="估时偏差率"
        tag="自动"
        :value="estimateText"
        unit="%"
        :sub="estimateSub"
        :locked="report.estimate.locked"
        :need="report.estimate.need"
        need-unit="个已完成的任务"
        note="实际净用时（扣掉暂停）与预计用时的相对偏差；虚线上方表示「比预计花得久」。"
      >
        <ChartBox :option="charts.scatter" :height="206" />
      </MetricCard>

      <MetricCard
        index="04"
        title="延期次数与原因"
        tag="半自动"
        semi
        :value="String(report.reasons.total)"
        unit="次"
        :sub="`涉及 ${report.reasons.tasksWithSnooze} 个任务 · 平均每任务 ${report.reasons.avgPerTask.toFixed(1)} 次`"
        :locked="report.reasons.locked"
        :need="report.reasons.need"
        need-unit="次「稍后开始」"
        note="原因来自你点「稍后开始」时的那次选择：9 个常见原因，或者自己写一句。"
      >
        <ChartBox :option="charts.reasons" :height="196" />
        <p class="chart-cap">按任务类型看原因构成</p>
        <ChartBox :option="charts.stack" :height="112" />
        <p v-if="report.reasons.custom.length" class="chart-cap custom-reasons" data-test="custom-reasons">
          自己写的：{{ report.reasons.custom.slice(0, 3).join(' · ') }}
        </p>
      </MetricCard>

      <MetricCard
        index="05"
        title="高拖延情境 Top3"
        tag="半自动"
        semi
        :value="report.situations.top3.length ? String(Math.round(report.situations.top3[0].avg)) : '—'"
        unit="分钟"
        :sub="report.situations.top3.length ? `平均晚 · 难度 ${report.situations.top3[0].difficulty} · 压力 ${report.situations.top3[0].stress} · ${typeLabel(report.situations.top3[0].type)}` : ''"
        :locked="report.situations.locked"
        :need="report.situations.need"
        need-unit="件同类情境的任务"
        note="分组是「难度 × 压力 × 任务类型」，样本少于 3 件的情境自动隐藏，不做小样本推断。"
      >
        <div class="mini-seg">
          <button
            v-for="t in ['homework', 'review', 'group']"
            :key="t"
            type="button"
            class="mini-seg__item"
            :class="{ 'is-active': heatType === t }"
            :data-test="'heat-' + t"
            @click="heatType = t"
          >
            {{ typeLabel(t) }}
          </button>
        </div>

        <ChartBox v-if="heatCells.length" :option="charts.heat" :height="190" />
        <p v-else class="heat-empty">这一类任务的样本还不够，暂时不画；换一个类型看看。</p>

        <ol class="top3">
          <li
            v-for="(g, i) in report.situations.top3"
            :key="g.type + g.difficulty + g.stress"
            class="top3__item"
          >
            <span class="top3__rank">{{ i + 1 }}</span>
            <div class="top3__body">
              <p class="top3__name">难度 {{ g.difficulty }} · 压力 {{ g.stress }}</p>
              <p class="top3__meta">{{ typeLabel(g.type) }} · {{ g.n }} 件样本</p>
            </div>
            <span class="top3__avg num">晚 {{ Math.round(g.avg) }} 分</span>
          </li>
        </ol>
      </MetricCard>

      <MetricCard
        index="06"
        title="提醒响应率"
        tag="自动"
        :value="responseText"
        unit="%"
        :sub="responseSub"
        :locked="report.response.locked"
        :need="report.response.need"
        need-unit="次提醒"
        note="只统计页面在线时推送的提醒；重新打开页面补发的那条不算「提醒把你叫起来」。"
      >
        <ChartBox :option="charts.funnel" :height="176" />
      </MetricCard>
    </div>

    <section v-if="insights.length" class="card insights" data-test="insights">
      <h2 class="insights__title">这段时间的规律</h2>
      <ul class="insights__list">
        <li v-for="(line, i) in insights" :key="i">{{ line }}</li>
      </ul>
      <p class="insights__note">
        建议只基于你自己的记录，不做评价。想验证某条，可以只改一个变量再记一周。
      </p>
    </section>

    <p v-if="report.taskCount" class="report-foot">
      统计范围：{{ ranges.find((r) => r.v === range).l }} · 共 {{ report.eventCount }} 条行为记录
    </p>
  </div>
</template>

<style scoped>
.range {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--c-bg-deep);
  gap: 2px;
  flex-wrap: wrap;
}

.range__item {
  padding: 5px 12px;
  border-radius: 8px;
  font-size: 12px;
  color: var(--c-ink-3);
  white-space: nowrap;
}

.range__item.is-active {
  background: var(--c-surface);
  color: var(--c-ink);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(29, 35, 49, 0.08);
}

.report-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.report-bar__stats {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12.5px;
  color: var(--c-ink-2);
  flex-wrap: wrap;
}

.report-bar__stats b {
  font-size: 16px;
  color: var(--c-ink);
  margin-right: 2px;
}

.report-bar__dot {
  color: var(--c-line-strong);
}

.report-bar__actions {
  display: flex;
  gap: 8px;
}

.report-empty {
  padding: 40px 20px;
}

.report-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
}

.chart-cap {
  margin: 6px 0 2px;
  font-size: 10.5px;
  color: var(--c-ink-3);
}

.custom-reasons {
  color: var(--c-ink-2);
  line-height: 1.6;
}

.heat-empty {
  padding: 42px 12px;
  text-align: center;
  font-size: 12px;
  color: var(--c-ink-3);
}

.mini-seg {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--c-bg-deep);
  margin: 8px 0 4px;
}

.mini-seg__item {
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  color: var(--c-ink-3);
}

.mini-seg__item.is-active {
  background: var(--c-surface);
  color: var(--c-ink);
  font-weight: 600;
}

.top3 {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.top3__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--c-surface-2);
}

.top3__rank {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: var(--c-surface);
  color: var(--c-primary);
  font-size: 11px;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex: none;
}

.top3__body {
  min-width: 0;
  flex: 1;
}

.top3__name {
  font-size: 12.5px;
  font-weight: 600;
}

.top3__meta {
  margin-top: 2px;
  font-size: 11px;
  color: var(--c-ink-3);
}

.top3__avg {
  font-size: 12px;
  font-weight: 600;
  color: var(--c-warn);
  white-space: nowrap;
}

.insights {
  margin-top: 14px;
  padding: 16px 18px;
}

.insights__title {
  font-size: 14px;
  font-weight: 650;
}

.insights__list {
  margin: 10px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.insights__list li {
  font-size: 13px;
  line-height: 1.75;
  color: var(--c-ink-2);
}

.insights__note {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--c-line);
  font-size: 11.5px;
  color: var(--c-ink-3);
}

.report-foot {
  margin: 14px 0 4px;
  text-align: center;
  font-size: 11.5px;
  color: var(--c-ink-3);
}

@media (max-width: 900px) {
  .report-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 767px) {
  .report-bar {
    padding: 10px 12px;
  }

  .range__item {
    padding: 5px 9px;
    font-size: 11.5px;
  }
}
</style>
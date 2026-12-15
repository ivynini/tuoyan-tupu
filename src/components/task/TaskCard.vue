<script setup>
import { computed } from 'vue'
import { STATUS_META, TYPE_MAP } from '../../services/copy'
import { fmtCountdown, fmtDuration, fmtSmart } from '../../utils/time'

const props = defineProps({
  task: { type: Object, required: true },
  reasons: { type: Array, default: () => [] },
  rank: { type: Number, default: 0 }
})

const emit = defineEmits(['open', 'restart', 'mark-done'])

const typeMeta = computed(() => TYPE_MAP[props.task.type] || TYPE_MAP.homework)
const statusMeta = computed(() => STATUS_META[props.task.status] || STATUS_META.planned)

const isDropped = computed(() => props.task.status === 'dropped')
const isPartial = computed(
  () => props.task.status === 'done' && (props.task.completion ?? 0) < 100
)
const badgeLabel = computed(() =>
  isPartial.value ? `完成 ${props.task.completion}%` : statusMeta.value.label
)
const safeCompletion = computed(() =>
  Math.min(100, Math.max(0, Number(props.task.completion) || 0))
)

const statusClass = computed(() => {
  if (isPartial.value) return { 'badge--warn': true }
  return {
    'badge--primary': statusMeta.value.tone === 'primary',
    'badge--ok': statusMeta.value.tone === 'ok',
    'badge--accent': statusMeta.value.tone === 'accent',
    'badge--warn': statusMeta.value.tone === 'warn'
  }
})

const overdue = computed(
  () => props.task.deadline && props.task.status !== 'done' && props.task.deadline < Date.now()
)
</script>

<template>
  <article
    class="task-card"
    :style="{ '--type-color': typeMeta.color, '--type-soft': typeMeta.soft }"
    role="button"
    tabindex="0"
    data-test="task-card"
    @click="emit('open', task)"
    @keydown.enter.prevent="emit('open', task)"
    @keydown.space.prevent="emit('open', task)"
  >
    <span class="task-card__rail" aria-hidden="true" />

    <div class="task-card__body">
      <div class="task-card__top">
        <span class="task-card__type">
          <i class="type-dot" />
          {{ typeMeta.label }}
        </span>

        <span class="task-card__right">
          <span v-if="rank" class="task-card__rank num">TOP {{ rank }}</span>
          <span v-if="task.status === 'done' || task.status === 'dropped'" class="badge" :class="statusClass" data-test="card-status">
            {{ badgeLabel }}
          </span>
          <span v-else class="task-card__countdown" :class="{ 'is-late': overdue }">
            {{ fmtCountdown(task.deadline) }}
          </span>
        </span>
      </div>

      <h3 class="task-card__title">{{ task.title }}</h3>

      <p class="task-card__meta">
        <span>计划 {{ fmtSmart(task.plannedStart) }}</span>
        <span class="sep">·</span>
        <span>预计 {{ fmtDuration(task.estimatedMin) }}</span>
        <span class="sep">·</span>
        <span>截止 {{ fmtSmart(task.deadline) }}</span>
      </p>

      <p v-if="reasons.length" class="task-card__reasons">
        <span v-for="(reason, i) in reasons" :key="i" class="reason">{{ reason }}</span>
      </p>

      <p v-if="task.postponeCount > 0" class="task-card__postpone">
        已顺延 {{ task.postponeCount }} 次
      </p>

      <div v-if="isPartial" class="task-card__progress" data-test="card-progress">
        <span :style="{ width: safeCompletion + '%' }" />
      </div>

      <div v-if="isDropped" class="task-card__actions">
        <button class="btn btn--sm" type="button" data-test="card-restart" @click.stop="emit('restart', task)">
          重启任务
        </button>
        <button
          class="btn btn--sm btn--primary"
          type="button"
          data-test="card-markdone"
          @click.stop="emit('mark-done', task)"
        >
          标为完成
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.task-card {
  position: relative;
  display: flex;
  overflow: hidden;
  background: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-1);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.task-card:hover {
  transform: translateY(-1px);
  border-color: #d5dcf7;
  box-shadow: var(--shadow-2);
}

.task-card:focus-visible {
  outline: 2px solid var(--c-primary);
  outline-offset: 2px;
}

.task-card__rail {
  width: 4px;
  flex: none;
  background: var(--type-color);
  opacity: 0.85;
}

.task-card__body {
  flex: 1;
  min-width: 0;
  padding: 14px 16px 15px;
}

.task-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.task-card__type {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--type-color);
  background: var(--type-soft);
  padding: 3px 9px;
  border-radius: 999px;
}

.task-card__right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.task-card__rank {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--c-primary);
  background: var(--c-primary-soft);
  border-radius: 6px;
  padding: 2px 6px;
}

.task-card__countdown {
  font-size: 12px;
  color: var(--c-ink-3);
  white-space: nowrap;
}

.task-card__countdown.is-late {
  color: var(--c-warn);
  font-weight: 600;
}

.task-card__title {
  margin-top: 9px;
  font-size: 16.5px;
  font-weight: 600;
  line-height: 1.45;
  letter-spacing: 0.005em;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.task-card__meta {
  margin-top: 7px;
  font-size: 12.5px;
  color: var(--c-ink-3);
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.task-card__meta .sep {
  opacity: 0.6;
}

.task-card__reasons {
  margin-top: 9px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.reason {
  font-size: 11.5px;
  color: var(--c-primary-strong);
  background: var(--c-primary-soft);
  border-radius: 6px;
  padding: 2px 7px;
}

.task-card__postpone {
  margin-top: 7px;
  font-size: 11.5px;
  color: var(--c-ink-3);
}

.task-card__progress {
  margin-top: 9px;
  height: 4px;
  border-radius: 999px;
  background: var(--c-line);
  overflow: hidden;
}

.task-card__progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--c-primary);
}

.task-card__actions {
  margin-top: 11px;
  display: flex;
  gap: 8px;
}

@media (max-width: 767px) {
  .task-card__body {
    padding: 13px 14px 14px;
  }

  .task-card__title {
    font-size: 15.5px;
  }
}
</style>
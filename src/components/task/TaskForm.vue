<script setup>
import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { RATINGS, TASK_TYPES } from '../../services/copy'
import { fromInputValue, nextSlot, toInputValue } from '../../utils/time'
import RatingField from '../ui/RatingField.vue'

const props = defineProps({
  initial: { type: Object, default: null },
  mode: { type: String, default: 'create' },
  submitting: { type: Boolean, default: false }
})

const emit = defineEmits(['submit', 'cancel'])

const DAY_MS = 86400000

function atHour(dayOffset, hour, minute = 0) {
  const d = new Date()
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

function endOfDay(ts, addDay = 0) {
  const d = new Date(ts + addDay * DAY_MS)
  d.setHours(23, 59, 0, 0)
  return d.getTime()
}

function soonOrTomorrow(hour, minute = 0) {
  const today = atHour(0, hour, minute)
  return today > Date.now() ? today : atHour(1, hour, minute)
}

const baseStart = props.initial?.plannedStart ?? nextSlot()
const baseDeadline =
  props.initial?.deadline ??
  endOfDay(baseStart, endOfDay(baseStart) <= baseStart ? 1 : 0)

const form = reactive({
  title: props.initial?.title ?? '',
  type: props.initial?.type ?? 'homework',
  plannedStart: toInputValue(baseStart),
  deadline: toInputValue(baseDeadline),
  estimatedMin: props.initial?.estimatedMin ?? 45,
  difficulty: props.initial?.difficulty ?? 3,
  stress: props.initial?.stress ?? 3,
  interest: props.initial?.interest ?? 3,
  energy: props.initial?.energy ?? 3
})

const plannedQuick = [
  { label: '现在', get: () => Date.now() },
  { label: '今晚 20:00', get: () => soonOrTomorrow(20) },
  { label: '明天 09:00', get: () => atHour(1, 9) },
  { label: '明天 20:00', get: () => atHour(1, 20) }
]

const deadlineQuick = [
  { label: '今天 23:59', get: () => soonOrTomorrow(23, 59) },
  { label: '明天 23:59', get: () => atHour(1, 23, 59) },
  { label: '三天后', get: () => atHour(3, 23, 59) }
]

const durations = [15, 30, 45, 60, 90, 120]

/** 当前时间正好等于某个快捷选项时，把那个按钮点亮（和「预计用时」一样） */
function isQuick(field, q) {
  return form[field] === toInputValue(q.get())
}

function submit() {
  const title = form.title.trim()
  if (!title) {
    ElMessage.warning('先给任务起个名字')
    return
  }

  const plannedStart = fromInputValue(form.plannedStart)
  const deadline = fromInputValue(form.deadline)

  if (!plannedStart) {
    ElMessage.warning('选一下计划开始时间')
    return
  }
  if (!deadline) {
    ElMessage.warning('选一下截止时间')
    return
  }
  if (deadline <= plannedStart) {
    ElMessage.warning('截止时间要晚于计划开始时间')
    return
  }

  const estimatedMin = Number(form.estimatedMin)
  if (!Number.isFinite(estimatedMin) || estimatedMin < 5 || estimatedMin > 600) {
    ElMessage.warning('预计用时填 5–600 分钟之间')
    return
  }

  emit('submit', {
    title,
    type: form.type,
    plannedStart,
    deadline,
    estimatedMin: Math.round(estimatedMin),
    difficulty: form.difficulty,
    stress: form.stress,
    interest: form.interest,
    energy: form.energy
  })
}
</script>

<template>
  <form class="task-form" @submit.prevent="submit">
    <section class="card form-block">
      <div class="field">
        <label class="field__label" for="task-title">
          要做什么
          <span class="field__hint">写具体一点，模糊的任务更难开始</span>
        </label>
        <input
          id="task-title"
          v-model="form.title"
          class="input input--lg"
          type="text"
          maxlength="60"
          placeholder="比如：读完《乡土中国》前两章并写 300 字读书笔记"
          data-test="field-title"
          autocomplete="off"
        />
      </div>

      <div class="field">
        <span class="field__label">任务类型</span>
        <div class="seg type-seg" role="radiogroup" aria-label="任务类型">
          <button
            v-for="t in TASK_TYPES"
            :key="t.value"
            type="button"
            class="seg__item"
            :class="{ 'is-active': form.type === t.value }"
            role="radio"
            :aria-checked="form.type === t.value"
            :data-test="'type-' + t.value"
            @click="form.type = t.value"
          >
            {{ t.label }}
          </button>
        </div>
      </div>
    </section>

    <section class="card form-block">
      <div class="field-row">
        <div class="field">
          <label class="field__label" for="planned-start">
            计划开始
            <span class="field__hint">用来对比你实际开始的时间</span>
          </label>
          <input
            id="planned-start"
            v-model="form.plannedStart"
            class="input"
            type="datetime-local"
            data-test="field-planned-start"
          />
          <div class="quick-row">
            <button
              v-for="(q, qi) in plannedQuick"
              :key="q.label"
              type="button"
              class="chip chip--sm"
              :class="{ 'is-active': isQuick('plannedStart', q) }"
              :data-test="'quick-planned-' + qi"
              @click="form.plannedStart = toInputValue(q.get())"
            >
              {{ q.label }}
            </button>
          </div>
        </div>

        <div class="field">
          <label class="field__label" for="deadline">
            截止时间
            <span class="field__hint">决定提醒的紧迫程度</span>
          </label>
          <input
            id="deadline"
            v-model="form.deadline"
            class="input"
            type="datetime-local"
            data-test="field-deadline"
          />
          <div class="quick-row">
            <button
              v-for="(q, qi) in deadlineQuick"
              :key="q.label"
              type="button"
              class="chip chip--sm"
              :class="{ 'is-active': isQuick('deadline', q) }"
              :data-test="'quick-deadline-' + qi"
              @click="form.deadline = toInputValue(q.get())"
            >
              {{ q.label }}
            </button>
          </div>
        </div>
      </div>

      <div class="field">
        <label class="field__label" for="estimated">
          预计用时
          <span class="field__hint">不用很准，偏差本身就是报告里的一项</span>
        </label>
        <div class="duration-row">
          <div class="duration-input">
            <input
              id="estimated"
              v-model.number="form.estimatedMin"
              class="input"
              type="number"
              min="5"
              max="600"
              step="5"
              data-test="field-estimated"
            />
            <span class="duration-unit">分钟</span>
          </div>
          <div class="quick-row quick-row--inline">
            <button
              v-for="d in durations"
              :key="d"
              type="button"
              class="chip chip--sm"
              :class="{ 'is-active': Number(form.estimatedMin) === d }"
              @click="form.estimatedMin = d"
            >
              {{ d }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="card form-block">
      <div class="form-block__head">
        <h2 class="form-block__title">开始前的自评</h2>
        <p class="form-block__desc">1–5 分，凭直觉就好。这些分数会进入“高拖延情境”分析。</p>
      </div>

      <div class="rating-grid">
        <RatingField
          v-for="r in RATINGS"
          :key="r.key"
          v-model="form[r.key]"
          :label="r.label"
          :low="r.low"
          :high="r.high"
          :name="r.key"
        />
      </div>
    </section>

    <div class="form-actions">
      <button type="button" class="btn btn--ghost" @click="emit('cancel')">取消</button>
      <button
        type="submit"
        class="btn btn--primary"
        :disabled="submitting"
        data-test="btn-submit"
      >
        {{ mode === 'edit' ? '保存修改' : '加入清单' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.task-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-block {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.form-block__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.form-block__title {
  font-size: 15px;
  font-weight: 650;
}

.form-block__desc {
  font-size: 12.5px;
  color: var(--c-ink-3);
  line-height: 1.6;
}

.type-seg {
  width: 100%;
}

.type-seg .seg__item {
  flex: 1;
  text-align: center;
  padding: 9px 12px;
}

.chip--sm {
  height: 30px;
  padding: 0 11px;
  font-size: 12.5px;
}

.duration-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.duration-input {
  position: relative;
  width: 150px;
}

.duration-input .input {
  padding-right: 46px;
}

.duration-unit {
  position: absolute;
  right: 13px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12.5px;
  color: var(--c-ink-3);
  pointer-events: none;
}

.quick-row--inline {
  margin-top: 0;
}

.rating-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px 20px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 2px;
}

@media (max-width: 767px) {
  .form-block {
    padding: 15px;
    gap: 16px;
  }

  /* 手机上半栏放不下四个 30px 的按钮，收到一行里 */
  .quick-row {
    gap: 6px;
  }

  .quick-row .chip--sm {
    padding: 0 9px;
    font-size: 12px;
    white-space: nowrap;
  }

  .rating-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .duration-input {
    width: 100%;
  }

  .form-actions {
    position: sticky;
    bottom: calc(66px + var(--safe-b));
    background: linear-gradient(to top, var(--c-bg) 70%, rgba(244, 246, 251, 0));
    padding: 12px 0 6px;
  }

  .form-actions .btn {
    flex: 1;
  }
}

@media (max-width: 374px) {
  .quick-row .chip--sm {
    padding: 0 8px;
    font-size: 11.5px;
  }
}
</style>
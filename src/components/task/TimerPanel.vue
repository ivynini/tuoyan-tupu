<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { listEvents } from '../../services/events'
import { computeTiming, fmtClockDuration } from '../../services/timer'
import { useTaskStore } from '../../stores/tasks'
import { fmtDuration } from '../../utils/time'

const props = defineProps({
  task: { type: Object, required: true }
})

const emit = defineEmits(['finish'])

const store = useTaskStore()
const events = ref([])
const now = ref(Date.now())
let ticker = null

async function refresh() {
  events.value = await listEvents(props.task.id)
  now.value = Date.now()
}

onMounted(async () => {
  await refresh()
  ticker = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  clearInterval(ticker)
})

watch(
  () => [props.task.status, props.task.id],
  async () => {
    await refresh()
  }
)

const timing = computed(() => computeTiming(props.task, events.value, now.value))
const elapsedText = computed(() => fmtClockDuration(timing.value.net))
const plannedMs = computed(() => Math.max(1, props.task.estimatedMin || 30) * 60000)
const progress = computed(() => Math.min(100, (timing.value.net / plannedMs.value) * 100))
const overtime = computed(() => timing.value.net > plannedMs.value)

const pausedText = computed(() =>
  timing.value.paused > 0 ? `中途暂停 ${fmtClockDuration(timing.value.paused)}` : ''
)

async function pause() {
  await store.pause(props.task.id)
  await refresh()
  ElMessage.info('已暂停，随时回来')
}

async function resume() {
  await store.resume(props.task.id)
  await refresh()
  ElMessage.success('继续计时')
}
</script>

<template>
  <section class="card timer" data-test="timer-panel">
    <div class="timer__head">
      <span class="timer__label">
        <span class="timer__pulse" :class="{ 'is-paused': task.status === 'paused' }" />
        {{ task.status === 'paused' ? '已暂停' : '正在计时' }}
      </span>
      <span class="timer__planned">预计 {{ fmtDuration(task.estimatedMin) }}</span>
    </div>

    <p class="timer__clock num" data-test="timer-clock">{{ elapsedText }}</p>

    <div class="timer__bar" aria-hidden="true">
      <span class="timer__fill" :class="{ 'is-over': overtime }" :style="{ width: progress + '%' }" />
    </div>

    <p class="timer__hint">
      <template v-if="task.status === 'paused'">
        停在这里也没关系，点「继续」接着算。
      </template>
      <template v-else-if="overtime">已经超过预计用时，剩下的收个尾就好。</template>
      <template v-else>净用时只统计真正在做的时段，暂停的不算。</template>
    </p>

    <p v-if="pausedText" class="timer__paused">{{ pausedText }}</p>

    <div class="timer__actions">
      <button
        v-if="task.status === 'running'"
        type="button"
        class="btn"
        data-test="timer-pause"
        @click="pause"
      >
        暂停
      </button>
      <button
        v-else
        type="button"
        class="btn btn--primary"
        data-test="timer-resume"
        @click="resume"
      >
        继续
      </button>
      <button type="button" class="btn" data-test="timer-finish" @click="emit('finish')">
        收工
      </button>
    </div>
  </section>
</template>

<style scoped>
.timer {
  padding: 16px 18px;
  margin-bottom: 12px;
  background: linear-gradient(180deg, #fbfcff, #ffffff 60%);
  border-color: #e0e5f7;
}

.timer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.timer__label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--c-primary);
}

.timer__pulse {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--c-primary);
  box-shadow: 0 0 0 0 rgba(91, 108, 255, 0.45);
  animation: pulse 1.8s infinite;
}

.timer__pulse.is-paused {
  background: var(--c-accent);
  animation: none;
  box-shadow: none;
}

@keyframes pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(91, 108, 255, 0.4);
  }
  70% {
    box-shadow: 0 0 0 9px rgba(91, 108, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(91, 108, 255, 0);
  }
}

.timer__planned {
  font-size: 12px;
  color: var(--c-ink-3);
}

.timer__clock {
  margin-top: 6px;
  font-size: 40px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.1;
  color: var(--c-ink);
  font-variant-numeric: tabular-nums;
}

.timer__bar {
  margin-top: 12px;
  height: 6px;
  border-radius: 4px;
  background: var(--c-bg-deep);
  overflow: hidden;
}

.timer__fill {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: linear-gradient(90deg, #8f9bff, var(--c-primary));
  transition: width 0.4s ease;
}

.timer__fill.is-over {
  background: linear-gradient(90deg, #ffc46b, var(--c-accent));
}

.timer__hint {
  margin-top: 9px;
  font-size: 12px;
  color: var(--c-ink-3);
}

.timer__paused {
  margin-top: 4px;
  font-size: 12px;
  color: var(--c-ink-3);
}

.timer__actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}

.timer__actions .btn {
  flex: 1;
}

@media (max-width: 767px) {
  .timer__clock {
    font-size: 34px;
  }
}
</style>
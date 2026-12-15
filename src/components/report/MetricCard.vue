<script setup>
defineProps({
  index: { type: String, required: true },
  title: { type: String, required: true },
  tag: { type: String, default: '自动' },
  semi: { type: Boolean, default: false },
  value: { type: String, default: '' },
  unit: { type: String, default: '' },
  sub: { type: String, default: '' },
  note: { type: String, default: '' },
  locked: { type: Boolean, default: false },
  need: { type: Number, default: 0 },
  needUnit: { type: String, default: '个任务' },
  wide: { type: Boolean, default: false }
})
</script>

<template>
  <article class="metric card" :class="{ 'metric--wide': wide }" :data-metric="title">
    <header class="metric__head">
      <span class="metric__index">{{ index }}</span>
      <h2 class="metric__title">{{ title }}</h2>
      <span class="tag" :class="semi ? 'tag--semi' : 'tag--auto'" :title="semi ? '需要你的自评或单选参与' : '完全由行为记录算出'">
        {{ tag }}
      </span>
    </header>

    <div v-if="locked" class="metric__locked" data-test="metric-locked">
      <p class="metric__lock-title">再记录 {{ need }} {{ needUnit }}即可解锁</p>
      <p class="metric__lock-desc">样本太少时算出来会误导你，先攒一攒。</p>
      <div class="metric__dots">
        <i v-for="n in Math.min(need, 5)" :key="n" />
      </div>
    </div>

    <template v-else>
      <p class="metric__value">
        <span class="metric__num">{{ value }}</span>
        <span v-if="unit" class="metric__unit">{{ unit }}</span>
      </p>
      <p v-if="sub" class="metric__sub">{{ sub }}</p>

      <div class="metric__chart">
        <slot />
      </div>

      <p v-if="note" class="metric__note">{{ note }}</p>
    </template>
  </article>
</template>

<style scoped>
.metric {
  display: flex;
  flex-direction: column;
  padding: 16px 18px 14px;
  min-width: 0;
}

.metric--wide {
  grid-column: span 2;
}

.metric__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.metric__index {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--c-primary);
  background: rgba(91, 108, 255, 0.1);
  border-radius: 6px;
  padding: 2px 6px;
  font-variant-numeric: tabular-nums;
}

.metric__title {
  font-size: 14px;
  font-weight: 650;
  margin: 0;
}

.tag {
  margin-left: auto;
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 600;
  white-space: nowrap;
}

.tag--auto {
  color: var(--c-ok);
  background: rgba(47, 163, 123, 0.1);
}

.tag--semi {
  color: var(--c-violet);
  background: rgba(139, 92, 246, 0.1);
}

.metric__value {
  margin-top: 10px;
  display: flex;
  align-items: baseline;
  gap: 4px;
  line-height: 1.1;
}

.metric__num {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--c-ink);
  font-variant-numeric: tabular-nums;
}

.metric__unit {
  font-size: 12px;
  color: var(--c-ink-3);
}

.metric__sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--c-ink-2);
  line-height: 1.5;
}

.metric__chart {
  margin-top: 8px;
  flex: 1;
  min-height: 0;
}

.metric__note {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--c-line);
  font-size: 11px;
  color: var(--c-ink-3);
  line-height: 1.55;
}

.metric__locked {
  margin-top: 12px;
  padding: 16px;
  border-radius: 12px;
  background: repeating-linear-gradient(
    135deg,
    var(--c-surface-2),
    var(--c-surface-2) 8px,
    #fbfcff 8px,
    #fbfcff 16px
  );
  border: 1px dashed var(--c-line);
}

.metric__lock-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--c-ink-2);
}

.metric__lock-desc {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--c-ink-3);
}

.metric__dots {
  display: flex;
  gap: 5px;
  margin-top: 10px;
}

.metric__dots i {
  width: 22px;
  height: 4px;
  border-radius: 3px;
  background: var(--c-line);
}

@media (max-width: 767px) {
  .metric--wide {
    grid-column: span 1;
  }

  .metric__num {
    font-size: 26px;
  }
}
</style>
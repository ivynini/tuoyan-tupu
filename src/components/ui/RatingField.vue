<script setup>
const props = defineProps({
  modelValue: { type: Number, default: 3 },
  label: { type: String, required: true },
  low: { type: String, default: '' },
  high: { type: String, default: '' },
  name: { type: String, default: 'rating' }
})

const emit = defineEmits(['update:modelValue'])
const options = [1, 2, 3, 4, 5]
</script>

<template>
  <div class="rating">
    <div class="rating__head">
      <span class="rating__label">{{ label }}</span>
      <span class="rating__value num">{{ props.modelValue }}/5</span>
    </div>

    <div class="rating__scale" role="radiogroup" :aria-label="label">
      <button
        v-for="n in options"
        :key="n"
        type="button"
        class="rating__dot"
        :class="{ 'is-on': n <= props.modelValue, 'is-current': n === props.modelValue }"
        role="radio"
        :aria-checked="n === props.modelValue"
        :aria-label="`${label} ${n} 分`"
        :data-test="`rate-${name}-${n}`"
        @click="emit('update:modelValue', n)"
      >
        <span class="num">{{ n }}</span>
      </button>
    </div>

    <div class="rating__ends">
      <span>{{ low }}</span>
      <span>{{ high }}</span>
    </div>
  </div>
</template>

<style scoped>
.rating {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.rating__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.rating__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--c-ink-2);
}

.rating__value {
  font-size: 11.5px;
  color: var(--c-ink-3);
}

.rating__scale {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}

.rating__dot {
  height: 38px;
  border-radius: 10px;
  border: 1px solid var(--c-line-strong);
  background: var(--c-surface);
  color: var(--c-ink-3);
  font-size: 13px;
  transition: all 0.16s ease;
}

.rating__dot:hover {
  border-color: var(--c-primary);
  color: var(--c-primary);
}

.rating__dot.is-on {
  background: var(--c-primary-soft);
  border-color: #c9d0ff;
  color: var(--c-primary-strong);
}

.rating__dot.is-current {
  background: var(--c-primary);
  border-color: var(--c-primary);
  color: #fff;
  box-shadow: 0 4px 12px rgba(91, 108, 255, 0.3);
}

.rating__dot:focus-visible {
  outline: 2px solid var(--c-primary);
  outline-offset: 2px;
}

.rating__ends {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--c-ink-3);
}
</style>
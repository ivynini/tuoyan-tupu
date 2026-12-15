<script setup>
defineProps({
  title: { type: String, default: '这里还是空的' },
  desc: { type: String, default: '' }
})
</script>

<template>
  <div class="empty">
    <div class="empty__art" aria-hidden="true">
      <svg viewBox="0 0 64 64" width="52" height="52" fill="none">
        <rect x="10" y="16" width="44" height="34" rx="9" stroke="var(--c-line-strong)" stroke-width="2" />
        <path d="M22 27h20M22 34h13" stroke="var(--c-line-strong)" stroke-width="2" stroke-linecap="round" />
        <circle cx="47" cy="17" r="7" fill="var(--c-primary-soft)" stroke="var(--c-primary)" stroke-width="1.6" />
        <path d="M47 14v6M44 17h6" stroke="var(--c-primary)" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    </div>
    <p class="empty__title">{{ title }}</p>
    <p v-if="desc" class="empty__desc">{{ desc }}</p>
    <div v-if="$slots.action" class="empty__action">
      <slot name="action" />
    </div>
  </div>
</template>

<style scoped>
.empty__art {
  display: flex;
  justify-content: center;
  margin-bottom: 4px;
}

.empty__action {
  margin-top: 18px;
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}
</style>
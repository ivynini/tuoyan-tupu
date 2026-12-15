<script setup>
import { useRoute } from 'vue-router'

const route = useRoute()

const items = [
  { to: '/', label: '任务', match: ['list', 'detail'] },
  { to: '/task/new', label: '新建', match: ['new'] },
  { to: '/report', label: '报告', match: ['report'] },
  { to: '/settings', label: '设置', match: ['settings'] }
]

const isActive = (item) => item.match.includes(route.name)
</script>

<template>
  <nav class="tabbar" aria-label="底部导航">
    <router-link
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="tabbar__item"
      :class="{ 'is-active': isActive(item), 'is-primary': item.label === '新建' }"
      :data-test="'tab-' + item.label"
    >
      <span class="tabbar__icon">
        <svg v-if="item.label === '任务'" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M8 6h12M8 12h12M8 18h7" />
          <circle cx="4" cy="6" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="4" cy="12" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="4" cy="18" r="1.1" fill="currentColor" stroke="none" />
        </svg>
        <svg v-else-if="item.label === '新建'" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8.5v7M8.5 12h7" />
        </svg>
        <svg v-else-if="item.label === '报告'" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M5 19V10M12 19V5M19 19v-6" />
        </svg>
        <svg v-else viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h16" />
          <circle cx="15" cy="7" r="1.8" fill="var(--c-bg)" />
          <circle cx="9" cy="17" r="1.8" fill="var(--c-bg)" />
        </svg>
      </span>
      <span class="tabbar__label">{{ item.label }}</span>
    </router-link>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  display: none;
  padding: 6px 8px calc(6px + var(--safe-b));
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: saturate(180%) blur(16px);
  border-top: 1px solid var(--c-line);
}

.tabbar__item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 0;
  color: var(--c-ink-3);
  border-radius: 12px;
  transition: color 0.16s ease;
}

.tabbar__item.is-active {
  color: var(--c-primary);
}

.tabbar__item.is-primary {
  color: var(--c-ink-2);
}

.tabbar__item.is-primary .tabbar__icon {
  width: 34px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--c-primary-soft);
  color: var(--c-primary);
}

.tabbar__icon {
  display: grid;
  place-items: center;
  height: 26px;
}

.tabbar__label {
  font-size: 10.5px;
  letter-spacing: 0.02em;
}

@media (max-width: 767px) {
  .tabbar {
    display: flex;
  }
}
</style>
<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import ReminderLayer from '../reminder/ReminderLayer.vue'
import ProcrastinationWarn from '../warn/ProcrastinationWarn.vue'
import { useAppearance } from '../../composables/useAppearance'
import { useBuildWatch } from '../../composables/useBuildWatch'
import { useReminderBridge } from '../../composables/useReminderBridge'
import TabBar from './TabBar.vue'

useAppearance()
useBuildWatch()
useReminderBridge()

const route = useRoute()
const scrolled = ref(false)

const onScroll = () => {
  scrolled.value = window.scrollY > 4
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
})

const nav = [
  { to: '/', label: '任务', match: ['list', 'new', 'detail'] },
  { to: '/report', label: '报告', match: ['report'] },
  { to: '/settings', label: '设置', match: ['settings'] }
]

const isActive = (item) => item.match.includes(route.name)
const pageTitle = computed(() => route.meta?.title || '')
</script>

<template>
  <div class="shell">
    <header class="topbar" :class="{ 'is-scrolled': scrolled }">
      <div class="topbar__inner">
        <router-link to="/" class="brand" aria-label="回到任务列表">
          <span class="brand__mark">拖</span>
          <span class="brand__text">
            <strong>拖延图谱</strong>
            <small>看懂自己为什么没开始</small>
          </span>
        </router-link>

        <nav class="topnav" aria-label="主导航">
          <router-link
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="topnav__link"
            :class="{ 'is-active': isActive(item) }"
          >
            {{ item.label }}
          </router-link>
        </nav>
      </div>
    </header>

    <main class="app-main">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" :key="pageTitle + route.fullPath" />
        </transition>
      </router-view>
    </main>

    <TabBar />
    <ReminderLayer />
    <ProcrastinationWarn />
  </div>
</template>
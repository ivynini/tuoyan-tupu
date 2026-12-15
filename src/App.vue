<script setup>
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from './components/ui/AppShell.vue'
import { db } from './db/schema'
import { seedDemoData } from './db/seed'
import { useTaskStore } from './stores/tasks'

const route = useRoute()
const store = useTaskStore()

// 演示入口：?demo=1 只在没有数据时灌一套；?demo=reset 强制覆盖
onMounted(async () => {
  if (!store.ready) await store.load()
  const search = new URLSearchParams(window.location.search)
  const flag = route.query.demo ?? search.get('demo')
  if (flag !== '1' && flag !== 'true' && flag !== 'reset') return
  if (flag !== 'reset' && (await db.tasks.count()) > 0) return
  await seedDemoData()
  await store.load()
})
</script>

<template>
  <AppShell />
</template>
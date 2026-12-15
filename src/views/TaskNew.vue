<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import TaskForm from '../components/task/TaskForm.vue'
import { useTaskStore } from '../stores/tasks'

const router = useRouter()
const store = useTaskStore()
const submitting = ref(false)

onMounted(() => {
  if (!store.ready) store.load()
})

async function onSubmit(payload) {
  submitting.value = true
  try {
    await store.create(payload)
    ElMessage.success('已加入清单')
    router.replace({ name: 'list' })
  } catch (err) {
    ElMessage.error(`保存没成功：${err?.message || '未知错误'}`)
  } finally {
    submitting.value = false
  }
}
</script>



<template>
  <div class="page-head">
    <div>
      <h1>新建任务</h1>
      <p>先定一个“计划开始”，它会成为之后对比的基准。</p>
    </div>
  </div>

  <TaskForm :submitting="submitting" @submit="onSubmit" @cancel="router.back()" />
</template>
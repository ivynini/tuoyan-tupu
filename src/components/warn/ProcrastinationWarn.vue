<script setup>
import { onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { useWarnStore } from '../../stores/warn'
import { useTaskStore } from '../../stores/tasks'
import { WARN_TITLE } from '../../services/procrastinationWarnings'

const warn = useWarnStore()
const tasks = useTaskStore()
const router = useRouter()

/** 现在就开始：进计时，并跳到这个任务，让人看得见计时器在走 */
async function startNow() {
  const id = warn.taskId
  warn.close()
  if (!id) return
  if (!tasks.byId(id)) {
    ElMessage.info('这个任务已经不在列表里了')
    return
  }
  await tasks.start(id, 'warn')
  try {
    await router.push({ name: 'detail', params: { id } })
  } catch {
    // 详情页是按需加载的 chunk；页面开太久、chunk 被新 build 换掉时会失败
    ElMessage.info('任务页没打开，刷新一下页面再试')
    return
  }
  ElMessage.success('开始计时')
}

function dismiss() {
  warn.close()
}

function onKeydown(e) {
  if (e.key === 'Escape' && warn.visible) dismiss()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div v-if="warn.visible" class="warn-overlay" data-test="warn-overlay" @click.self="dismiss">
    <div class="warn-dialog" role="alertdialog" aria-modal="true" aria-labelledby="warn-title">
      <div class="warn-icon" aria-hidden="true">⏳</div>
      <h2 id="warn-title" class="warn-title">{{ WARN_TITLE }}</h2>
      <p v-if="warn.taskTitle" class="warn-task">{{ warn.taskTitle }}</p>
      <p class="warn-text" data-test="warn-text">{{ warn.text }}</p>
      <div class="warn-actions">
        <button type="button" class="btn" data-test="warn-dismiss" @click="dismiss">
          知道了，仍要延后
        </button>
        <button type="button" class="btn btn--primary" data-test="warn-start" @click="startNow">
          还是现在开始
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.warn-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(20, 24, 36, 0.5);
  backdrop-filter: blur(6px);
  animation: warn-fade 0.2s ease;
}

.warn-dialog {
  width: min(420px, 100%);
  max-height: min(88dvh, 640px);
  overflow: auto;
  background: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius);
  box-shadow: 0 24px 70px rgba(20, 24, 36, 0.3);
  padding: 26px 26px 22px;
  text-align: center;
  animation: warn-pop 0.22s ease;
}

.warn-icon {
  width: 52px;
  height: 52px;
  margin: 0 auto 12px;
  display: grid;
  place-items: center;
  font-size: 24px;
  border-radius: 16px;
  background: var(--c-accent-soft);
}

.warn-title {
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.warn-task {
  margin-top: 8px;
  font-size: 13px;
  color: var(--c-ink-2);
}

.warn-text {
  margin-top: 14px;
  font-size: 14px;
  line-height: 1.75;
  color: var(--c-ink);
  background: var(--c-surface-2);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  text-align: left;
}

.warn-actions {
  display: flex;
  gap: 10px;
  margin-top: 20px;
}

.warn-actions .btn {
  flex: 1;
  height: 44px;
  font-size: 14.5px;
}

@media (max-width: 420px) {
  .warn-overlay {
    padding: 16px;
  }

  .warn-dialog {
    padding: 22px 18px 18px;
  }

  .warn-title {
    font-size: 17.5px;
  }

  .warn-actions {
    flex-direction: column-reverse;
  }
}

@keyframes warn-fade {
  from {
    opacity: 0;
  }
}

@keyframes warn-pop {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.97);
  }
}
</style>
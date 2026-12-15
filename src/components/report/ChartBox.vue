<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { echarts } from '../../services/chartOptions'

const props = defineProps({
  option: { type: Object, required: true },
  height: { type: Number, default: 200 }
})

const el = ref(null)
let chart = null
let observer = null

onMounted(() => {
  chart = echarts.init(el.value, null, { renderer: 'canvas' })
  chart.setOption(props.option, true)
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(el.value)
})

watch(
  () => props.option,
  (option) => {
    chart?.setOption(option, true)
  },
  { deep: true }
)

onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="el" class="chartbox" :style="{ height: height + 'px' }" />
</template>

<style scoped>
.chartbox {
  width: 100%;
}
</style>
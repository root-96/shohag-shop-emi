import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue'

export function destroyChart(chart) {
  if (!chart) return null
  try {
    chart.destroy()
  } catch {}
  return null
}

export function useChartLifecycle(deps, renderFn, onDestroy) {
  watch(deps, () => nextTick(() => renderFn(true)), { flush: 'post' })
  onMounted(() => nextTick(() => renderFn(true)))
  onBeforeUnmount(() => onDestroy?.())
}

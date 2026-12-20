<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Chart from 'chart.js/auto'
import { useAppStore } from '../../composables/useAppStore.js'
import { destroyChart } from '../../composables/useChart.js'
import { getChartCommon, makeAvgLinePlugin, makeBarValueLabelPlugin } from '../../utils/chartHelpers.js'
import { formatCompactTaka, formatTaka } from '../../utils/format.js'

const store = useAppStore()
const collectionsChartRef = ref(null)
const forecastChartRef = ref(null)
const capitalChartRef = ref(null)
const colViewportRef = ref(null)
const forViewportRef = ref(null)

const colChartStyle = ref('bar')
const colChartZoom = ref('6m')
const forChartStyle = ref('bar')
const forChartZoom = ref('6m')
const selectedCollectionYm = ref('')
const selectedForecastYm = ref('')
const colViewportWidth = ref(480)
const forViewportWidth = ref(480)
const colVisibleMeta = reactive({ rangeLabel: '', total: 0, count: 0, canLeft: false, canRight: false })
const forVisibleMeta = reactive({ rangeLabel: '', dueTotal: 0, paidTotal: 0, count: 0, canLeft: false, canRight: false })

const dragState = { active: false, which: '', startX: 0, startScrollLeft: 0, moved: false, justDraggedUntil: 0 }
const scrollRaf = { col: 0, for: 0 }
const hasAutoScrolled = { col: false, for: false }
let collectionsChart = null
let forecastChart = null
let capitalChart = null
let resizeTimer = null

function computeTimelineWidthCss(count, zoom, viewportW) {
  if (zoom === 'all' || count <= 1) return '100%'
  const visibleSlots = zoom === '12m' ? 12 : 6
  const baseW = Math.max(300, Number(viewportW) || 480)
  const slotPx = Math.max(zoom === '12m' ? 44 : 68, Math.floor(baseW / visibleSlots))
  return `${Math.max(baseW, count * slotPx)}px`
}

const colCanvasWidthCss = computed(() =>
  computeTimelineWidthCss(
    (store.businessStats.value.collectionsTimeline || []).length,
    colChartZoom.value,
    colViewportWidth.value
  )
)
const forCanvasWidthCss = computed(() =>
  computeTimelineWidthCss(
    (store.businessStats.value.forecastTimeline || []).length,
    forChartZoom.value,
    forViewportWidth.value
  )
)

const selectedCollectionMonth = computed(() => {
  const tl = store.businessStats.value.collectionsTimeline || []
  if (!tl.length) return null
  if (selectedCollectionYm.value) {
    const found = tl.find((m) => m.ym === selectedCollectionYm.value)
    if (found) return found
  }
  return tl[store.businessStats.value.currentCollectionTimelineIdx] || tl[tl.length - 1] || null
})

const selectedForecastMonth = computed(() => {
  const fl = store.businessStats.value.forecastTimeline || []
  if (!fl.length) return null
  if (selectedForecastYm.value) {
    const found = fl.find((m) => m.ym === selectedForecastYm.value)
    if (found) return found
  }
  return fl[store.businessStats.value.currentForecastTimelineIdx] || fl[0] || null
})

function updateVisibleTimelineMeta(which) {
  const isCol = which === 'col'
  const vp = isCol ? colViewportRef.value : forViewportRef.value
  const list = isCol
    ? store.businessStats.value.collectionsTimeline || []
    : store.businessStats.value.forecastTimeline || []
  const meta = isCol ? colVisibleMeta : forVisibleMeta
  if (!list.length) {
    meta.rangeLabel = ''
    if (isCol) { meta.total = 0; meta.count = 0 }
    else { meta.dueTotal = 0; meta.paidTotal = 0; meta.count = 0 }
    meta.canLeft = false
    meta.canRight = false
    return
  }
  const scrollLeft = vp ? vp.scrollLeft : 0
  const clientW = vp ? vp.clientWidth : 0
  const scrollW = vp ? vp.scrollWidth : 0
  const zoom = isCol ? colChartZoom.value : forChartZoom.value
  let startIdx = 0
  let endIdx = list.length - 1
  if (zoom !== 'all' && scrollW > clientW + 4 && clientW > 0) {
    startIdx = Math.max(0, Math.min(list.length - 1, Math.floor((scrollLeft / scrollW) * list.length)))
    endIdx = Math.max(startIdx, Math.min(list.length - 1, Math.ceil(((scrollLeft + clientW) / scrollW) * list.length) - 1))
  }
  let sumAmt = 0
  let sumPaid = 0
  let sumCount = 0
  for (let i = startIdx; i <= endIdx; i++) {
    if (isCol) {
      sumAmt += list[i].amount || 0
      sumCount += list[i].count || 0
    } else {
      sumAmt += list[i].expected || 0
      sumPaid += list[i].paidAmount || 0
      sumCount += list[i].installments || 0
    }
  }
  meta.rangeLabel = startIdx === endIdx ? list[startIdx].fullLabel : `${list[startIdx].shortWithYear} – ${list[endIdx].shortWithYear}`
  if (isCol) {
    meta.total = sumAmt
    meta.count = sumCount
  } else {
    meta.dueTotal = sumAmt
    meta.paidTotal = sumPaid
    meta.count = sumCount
  }
  meta.canLeft = Boolean(vp && scrollLeft > 6)
  meta.canRight = Boolean(vp && scrollW > clientW + 6 && scrollLeft + clientW < scrollW - 6)
}

function onTimelineScroll(which) {
  if (scrollRaf[which]) cancelAnimationFrame(scrollRaf[which])
  scrollRaf[which] = requestAnimationFrame(() => {
    scrollRaf[which] = 0
    updateVisibleTimelineMeta(which)
  })
}

function panTimeline(which, dir) {
  const vp = which === 'col' ? colViewportRef.value : forViewportRef.value
  if (!vp) return
  vp.scrollBy({ left: dir * Math.max(180, Math.round(vp.clientWidth * 0.65)), behavior: 'smooth' })
}

function jumpTimelineToday(which, smooth = true) {
  const isCol = which === 'col'
  const vp = isCol ? colViewportRef.value : forViewportRef.value
  const stats = store.businessStats.value
  const list = isCol ? stats.collectionsTimeline || [] : stats.forecastTimeline || []
  if (!list.length) return
  let idx = isCol ? stats.currentCollectionTimelineIdx : stats.currentForecastTimelineIdx
  if (idx < 0 || idx >= list.length) idx = isCol ? list.length - 1 : 0
  if (isCol) selectedCollectionYm.value = list[idx].ym
  else selectedForecastYm.value = list[idx].ym
  if (!vp) return
  let targetLeft = 0
  if (vp.scrollWidth > vp.clientWidth) {
    targetLeft = isCol
      ? Math.max(0, Math.round(((idx + 1) / list.length) * vp.scrollWidth) - vp.clientWidth)
      : Math.max(0, Math.round((idx / list.length) * vp.scrollWidth))
  }
  if (smooth && typeof vp.scrollTo === 'function') vp.scrollTo({ left: targetLeft, behavior: 'smooth' })
  else vp.scrollLeft = targetLeft
  updateVisibleTimelineMeta(which)
}

function setTimelineZoom(which, zoom) {
  if (which === 'col') colChartZoom.value = zoom
  else forChartZoom.value = zoom
  nextTick(() => {
    if (which === 'col') renderCollectionsChart(true)
    else renderForecastChart(true)
    nextTick(() => jumpTimelineToday(which, false))
  })
}

function onTimelinePointerDown(which, e) {
  if (!e || e.pointerType !== 'mouse' || e.button !== 0) return
  const vp = which === 'col' ? colViewportRef.value : forViewportRef.value
  if (!vp || vp.scrollWidth <= vp.clientWidth) return
  dragState.active = true
  dragState.which = which
  dragState.startX = e.clientX
  dragState.startScrollLeft = vp.scrollLeft
  dragState.moved = false
}

function onTimelinePointerMove(e) {
  if (!dragState.active || !e) return
  const vp = dragState.which === 'col' ? colViewportRef.value : forViewportRef.value
  if (!vp) return
  const dx = e.clientX - dragState.startX
  if (Math.abs(dx) > 5) dragState.moved = true
  if (dragState.moved) vp.scrollLeft = dragState.startScrollLeft - dx
}

function onTimelinePointerUp() {
  if (!dragState.active) return
  if (dragState.moved) dragState.justDraggedUntil = Date.now() + 180
  dragState.active = false
  dragState.moved = false
}

function onTimelineWheel(which, e) {
  const vp = which === 'col' ? colViewportRef.value : forViewportRef.value
  if (!vp || vp.scrollWidth <= vp.clientWidth) return
  if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault()
    vp.scrollLeft += e.deltaY
  }
}

function destroyCharts() {
  collectionsChart = destroyChart(collectionsChart)
  forecastChart = destroyChart(forecastChart)
  capitalChart = destroyChart(capitalChart)
}

function renderCollectionsChart(animate = true) {
  const stats = store.businessStats.value
  if (
    !store.isUnlocked.value ||
    store.activeTab.value !== 'stats' ||
    store.statsSubTab.value !== 'cashflow' ||
    !stats ||
    stats.totalCustomers === 0
  ) {
    collectionsChart = destroyChart(collectionsChart)
    return
  }
  if (colViewportRef.value?.clientWidth > 0) {
    const cW = colViewportRef.value.clientWidth
    if (Math.abs(cW - colViewportWidth.value) > 2) {
      colViewportWidth.value = cW
      nextTick(() => renderCollectionsChart(animate))
      return
    }
  }
  const cfg = getChartCommon(store.resolvedTheme.value === 'dark', animate)
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  const colTl = stats.collectionsTimeline || []
  const selColYm = selectedCollectionMonth.value?.ym || ''
  const targetType = colChartStyle.value === 'line' ? 'line' : 'bar'

  if (animate === false && collectionsChart && collectionsChart.canvas === collectionsChartRef.value && collectionsChart.config.type === targetType) {
    const ds0 = collectionsChart.data.datasets[0]
    if (ds0) {
      if (targetType === 'line') {
        ds0.pointRadius = colTl.map((m) => (m.ym === selColYm ? 5 : m.amount > 0 ? 3 : 1.5))
        ds0.pointBackgroundColor = colTl.map((m) => (m.ym === selColYm ? palette.accent : palette.profit))
      } else {
        ds0.backgroundColor = colTl.map((m) => (m.ym === selColYm ? palette.profit : palette.profitSoft))
        ds0.borderWidth = colTl.map((m) => (m.ym === selColYm ? 1.5 : 0))
      }
      collectionsChart.update('none')
    }
    return
  }

  if (!collectionsChartRef.value?.isConnected) return
  collectionsChart = destroyChart(collectionsChart)

  const colPlugins = [makeAvgLinePlugin(palette, stats.avgMonthlyCollectionNonZero, 'Avg')]
  if (colChartStyle.value === 'bar') colPlugins.push(makeBarValueLabelPlugin(palette))

  collectionsChart = new Chart(collectionsChartRef.value, {
    type: targetType,
    plugins: colPlugins,
    data: {
      labels: colTl.map((m) => m.shortWithYear),
      datasets:
        colChartStyle.value === 'line'
          ? [
              {
                label: 'Total Collected',
                data: colTl.map((m) => m.amount),
                borderColor: palette.profit,
                backgroundColor: palette.profitSoft,
                borderWidth: 2.5,
                fill: true,
                tension: 0.32,
                pointRadius: colTl.map((m) => (m.ym === selColYm ? 5 : m.amount > 0 ? 3 : 1.5)),
                pointHoverRadius: 6,
                pointBackgroundColor: colTl.map((m) => (m.ym === selColYm ? palette.accent : palette.profit))
              }
            ]
          : [
              {
                label: 'Collected',
                data: colTl.map((m) => m.amount),
                backgroundColor: colTl.map((m) => (m.ym === selColYm ? palette.profit : palette.profitSoft)),
                borderColor: palette.profit,
                borderWidth: colTl.map((m) => (m.ym === selColYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              }
            ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      animation: { duration: animDuration },
      onClick(_evt, elements) {
        if (Date.now() < dragState.justDraggedUntil) return
        if (elements?.length > 0 && colTl[elements[0].index]) {
          selectedCollectionYm.value = colTl[elements[0].index].ym
        }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 8, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? colTl[idx] : null
              return row ? row.fullLabel + (row.isCurrentMonth ? ' (Current)' : '') : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? colTl[idx] : null
              if (!row) return ''
              const lines = [`Total: ৳ ${formatTaka(row.amount)} (${row.count} ${row.count === 1 ? 'payment' : 'payments'})`]
              if (row.profitCollected > 0) lines.push(`Est. Profit: ৳ ${formatTaka(row.profitCollected)}`)
              if (row.prevMonthDeltaPct !== null) lines.push(`vs prev month: ${row.prevMonthDeltaPct >= 0 ? '+' : ''}${row.prevMonthDeltaPct}%`)
              return lines
            }
          }
        }
      },
      scales: {
        x: {
          stacked: colChartStyle.value === 'bar',
          grid: { display: false },
          border: { color: palette.grid },
          ticks: {
            autoSkip: colChartZoom.value === 'all',
            maxRotation: 0,
            color(ctx) {
              const row = colTl[ctx.index]
              if (row?.isCurrentMonth) return palette.accent
              if (row?.ym === selColYm) return palette.ink
              return palette.inkMuted
            },
            font(ctx) {
              const row = colTl[ctx.index]
              return { family: commonFont.family, size: 10.5, weight: row && (row.isCurrentMonth || row.ym === selColYm) ? '700' : '500' }
            }
          }
        },
        y: {
          stacked: colChartStyle.value === 'bar',
          beginAtZero: true,
          suggestedMax: stats.avgMonthlyCollectionNonZero > 0 ? Math.round(stats.avgMonthlyCollectionNonZero * 1.2) : undefined,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  })

  nextTick(() => {
    if (!hasAutoScrolled.col && colViewportRef.value?.clientWidth > 0) {
      hasAutoScrolled.col = true
      jumpTimelineToday('col', false)
    } else {
      updateVisibleTimelineMeta('col')
    }
  })
}

function renderForecastChart(animate = true) {
  const stats = store.businessStats.value
  if (
    !store.isUnlocked.value ||
    store.activeTab.value !== 'stats' ||
    store.statsSubTab.value !== 'cashflow' ||
    !stats ||
    stats.totalCustomers === 0
  ) {
    forecastChart = destroyChart(forecastChart)
    return
  }
  if (forViewportRef.value?.clientWidth > 0) {
    const fW = forViewportRef.value.clientWidth
    if (Math.abs(fW - forViewportWidth.value) > 2) {
      forViewportWidth.value = fW
      nextTick(() => renderForecastChart(animate))
      return
    }
  }
  const cfg = getChartCommon(store.resolvedTheme.value === 'dark', animate)
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  const forTl = stats.forecastTimeline || []
  const selForYm = selectedForecastMonth.value?.ym || ''
  const targetType = forChartStyle.value === 'line' ? 'line' : 'bar'

  if (animate === false && forecastChart && forecastChart.canvas === forecastChartRef.value && forecastChart.config.type === targetType) {
    if (targetType === 'line' && forecastChart.data.datasets[0]) {
      forecastChart.data.datasets[0].pointRadius = forTl.map((m) => (m.ym === selForYm ? 5 : m.expected > 0 ? 3 : 1.5))
    } else if (forecastChart.data.datasets.length >= 3) {
      forecastChart.data.datasets[0].borderWidth = forTl.map((m) => (m.ym === selForYm ? 1.5 : 0))
      forecastChart.data.datasets[1].borderWidth = forTl.map((m) => (m.ym === selForYm ? 1.5 : 0))
      forecastChart.data.datasets[2].backgroundColor = forTl.map((m) => (m.ym === selForYm ? palette.accent : palette.accentSoft))
      forecastChart.data.datasets[2].borderWidth = forTl.map((m) => (m.ym === selForYm ? 1.5 : 0))
    }
    forecastChart.update('none')
    return
  }

  if (!forecastChartRef.value?.isConnected) return
  forecastChart = destroyChart(forecastChart)

  forecastChart = new Chart(forecastChartRef.value, {
    type: targetType,
    plugins: forChartStyle.value === 'bar' ? [makeBarValueLabelPlugin(palette)] : [],
    data: {
      labels: forTl.map((m) => m.shortWithYear),
      datasets:
        forChartStyle.value === 'line'
          ? [
              {
                label: 'Remaining Due',
                data: forTl.map((m) => m.expected),
                borderColor: palette.accent,
                backgroundColor: palette.accentSoft,
                borderWidth: 2.5,
                fill: true,
                tension: 0.3,
                pointRadius: forTl.map((m) => (m.ym === selForYm ? 5 : m.expected > 0 ? 3 : 1.5)),
                pointHoverRadius: 6
              },
              {
                label: 'Already Paid',
                data: forTl.map((m) => m.paidAmount),
                borderColor: palette.profit,
                backgroundColor: 'transparent',
                borderDash: [4, 3],
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 2.5
              }
            ]
          : [
              {
                label: 'Paid',
                data: forTl.map((m) => m.paidAmount),
                backgroundColor: palette.profitSoft,
                borderColor: palette.profit,
                borderWidth: forTl.map((m) => (m.ym === selForYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              },
              {
                label: 'Overdue',
                data: forTl.map((m) => m.overdueAmount),
                backgroundColor: 'rgba(220, 38, 38, 0.78)',
                borderColor: palette.danger,
                borderWidth: forTl.map((m) => (m.ym === selForYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              },
              {
                label: 'Upcoming',
                data: forTl.map((m) => m.upcomingAmount),
                backgroundColor: forTl.map((m) => (m.ym === selForYm ? palette.accent : palette.accentSoft)),
                borderColor: palette.accent,
                borderWidth: forTl.map((m) => (m.ym === selForYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              }
            ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      animation: { duration: animDuration },
      onClick(_evt, elements) {
        if (Date.now() < dragState.justDraggedUntil) return
        if (elements?.length > 0 && forTl[elements[0].index]) {
          selectedForecastYm.value = forTl[elements[0].index].ym
        }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 8, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? forTl[idx] : null
              return row ? row.fullLabel + (row.isCurrentMonth ? ' (Current)' : '') : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? forTl[idx] : null
              if (!row) return ''
              const lines = [
                `Scheduled Total: ৳ ${formatTaka(row.scheduledTotal)}`,
                `Remaining Due: ৳ ${formatTaka(row.expected)} (${row.installments} unpaid / ${row.totalInstallments} EMIs)`
              ]
              if (row.collectionEfficiencyPct !== null) lines.push(`Collection efficiency: ${row.collectionEfficiencyPct}%`)
              return lines
            }
          }
        }
      },
      scales: {
        x: {
          stacked: forChartStyle.value === 'bar',
          grid: { display: false },
          border: { color: palette.grid },
          ticks: {
            autoSkip: forChartZoom.value === 'all',
            maxRotation: 0,
            color(ctx) {
              const row = forTl[ctx.index]
              if (row?.isCurrentMonth) return palette.accent
              if (row?.ym === selForYm) return palette.ink
              return palette.inkMuted
            },
            font(ctx) {
              const row = forTl[ctx.index]
              return { family: commonFont.family, size: 10.5, weight: row && (row.isCurrentMonth || row.ym === selForYm) ? '700' : '500' }
            }
          }
        },
        y: {
          stacked: forChartStyle.value === 'bar',
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  })

  nextTick(() => {
    if (!hasAutoScrolled.for && forViewportRef.value?.clientWidth > 0) {
      hasAutoScrolled.for = true
      jumpTimelineToday('for', false)
    } else {
      updateVisibleTimelineMeta('for')
    }
  })
}

function renderCapitalChart(animate = true) {
  const stats = store.businessStats.value
  const capTl = stats?.capitalTimeline || []
  if (
    !store.isUnlocked.value ||
    store.activeTab.value !== 'stats' ||
    store.statsSubTab.value !== 'cashflow' ||
    !stats ||
    !(stats.buyingSummary?.dealsWithBuyingPrice > 0) ||
    capTl.length === 0 ||
    !capitalChartRef.value?.isConnected
  ) {
    capitalChart = destroyChart(capitalChart)
    return
  }
  const cfg = getChartCommon(store.resolvedTheme.value === 'dark', animate)
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  capitalChart = destroyChart(capitalChart)
  capitalChart = new Chart(capitalChartRef.value, {
    type: 'bar',
    data: {
      labels: capTl.map((m) => m.shortWithYear),
      datasets: [
        {
          label: 'Cash Out (Buy Cost)',
          data: capTl.map((m) => m.cashOut || 0),
          backgroundColor: palette.warnBg,
          borderRadius: 4,
          maxBarThickness: 28,
          order: 2
        },
        {
          label: 'Cash Back (Down + EMI)',
          data: capTl.map((m) => m.cashBack || 0),
          backgroundColor: palette.profit,
          borderRadius: 4,
          maxBarThickness: 28,
          order: 2
        },
        {
          type: 'line',
          label: 'Capital Tied Up',
          data: capTl.map((m) => m.cumulativeTiedUp || 0),
          borderColor: palette.accent,
          backgroundColor: palette.accent,
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          tension: 0.3,
          fill: false,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animDuration },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 10, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? capTl[idx] : null
              return row ? `${row.fullLabel}${row.isCurrentMonth ? ' (Current)' : ''}` : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? capTl[idx] : null
              if (!row) return ''
              const lines = []
              if (row.cashBack > 0) {
                lines.push(`Cash Back split: Down ৳ ${formatTaka(row.downBack)} + EMI ৳ ${formatTaka(row.emiBack)}`)
              }
              lines.push(`Net flow: ${row.netFlow >= 0 ? '+' : ''}৳ ${formatTaka(row.netFlow)}`)
              lines.push(`Tied up (cumulative): ৳ ${formatTaka(row.cumulativeTiedUp)}`)
              return lines
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false }, border: { color: palette.grid }, ticks: { color: palette.inkMuted, font: commonFont } },
        y: {
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  })
}

function onWindowResize() {
  if (resizeTimer) clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (store.activeTab.value !== 'stats' || store.statsSubTab.value !== 'cashflow' || !store.isUnlocked.value) return
    if (colViewportRef.value?.clientWidth > 0 && Math.abs(colViewportRef.value.clientWidth - colViewportWidth.value) > 2) {
      colViewportWidth.value = colViewportRef.value.clientWidth
      nextTick(() => renderCollectionsChart(false))
    } else {
      updateVisibleTimelineMeta('col')
    }
    if (forViewportRef.value?.clientWidth > 0 && Math.abs(forViewportRef.value.clientWidth - forViewportWidth.value) > 2) {
      forViewportWidth.value = forViewportRef.value.clientWidth
      nextTick(() => renderForecastChart(false))
    } else {
      updateVisibleTimelineMeta('for')
    }
  }, 150)
}

watch(
  () => [store.activeTab.value, store.statsSubTab.value, store.isUnlocked.value, store.businessStats.value, store.resolvedTheme.value],
  () => nextTick(() => { renderCollectionsChart(true); renderForecastChart(true); renderCapitalChart(true) }),
  { flush: 'post' }
)
watch(() => [colChartStyle.value, colChartZoom.value], () => nextTick(() => renderCollectionsChart(true)), { flush: 'post' })
watch(() => selectedCollectionYm.value, () => nextTick(() => renderCollectionsChart(false)), { flush: 'post' })
watch(() => [forChartStyle.value, forChartZoom.value], () => nextTick(() => renderForecastChart(true)), { flush: 'post' })
watch(() => selectedForecastYm.value, () => nextTick(() => renderForecastChart(false)), { flush: 'post' })

onMounted(() => {
  window.addEventListener('resize', onWindowResize, { passive: true })
  window.addEventListener('pointermove', onTimelinePointerMove, { passive: true })
  window.addEventListener('pointerup', onTimelinePointerUp)
  window.addEventListener('pointercancel', onTimelinePointerUp)
  nextTick(() => { renderCollectionsChart(true); renderForecastChart(true); renderCapitalChart(true) })
})
onBeforeUnmount(() => {
  destroyCharts()
  window.removeEventListener('resize', onWindowResize)
  window.removeEventListener('pointermove', onTimelinePointerMove)
  window.removeEventListener('pointerup', onTimelinePointerUp)
  window.removeEventListener('pointercancel', onTimelinePointerUp)
  if (resizeTimer) clearTimeout(resizeTimer)
  if (scrollRaf.col) cancelAnimationFrame(scrollRaf.col)
  if (scrollRaf.for) cancelAnimationFrame(scrollRaf.for)
})
</script>

<template>
  <div role="tabpanel" aria-labelledby="stats-subtab-cashflow">
    <div class="stats-charts-grid mb-3">
    <div class="ledger-card p-3">
      <div class="d-flex flex-wrap align-items-baseline justify-content-between gap-2 mb-2">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-bar-chart-line me-2" aria-hidden="true"></i>Monthly Collections
        </h2>
        <span class="small fw-semibold tabular" style="color: var(--profit-ink);">
          {{ colVisibleMeta.rangeLabel || (store.businessStats.value.monthlyCollections[0].shortLabel + ' – ' + store.businessStats.value.monthlyCollections[5].fullLabel) }}: ৳ {{ store.formatTaka(colVisibleMeta.rangeLabel ? colVisibleMeta.total : store.businessStats.value.totalLast6MonthsCollected) }}
        </span>
      </div>

      <div class="stats-chart-toolbar mb-2">
        <div class="stats-tool-group" role="group" aria-label="Scroll collections timeline">
          <button type="button" class="stats-tool-btn" aria-label="Scroll collections left to older months" :disabled="!colVisibleMeta.canLeft" @click="panTimeline('col', -1)">
            <i class="bi bi-chevron-left" aria-hidden="true"></i>
          </button>
          <button type="button" class="stats-tool-btn" @click="jumpTimelineToday('col', true)">Today</button>
          <button type="button" class="stats-tool-btn" aria-label="Scroll collections right to newer months" :disabled="!colVisibleMeta.canRight" @click="panTimeline('col', 1)">
            <i class="bi bi-chevron-right" aria-hidden="true"></i>
          </button>
        </div>

        <div class="stats-tool-group" role="group" aria-label="Collections zoom window">
          <button type="button" class="stats-tool-btn tabular" :class="{ 'is-active': colChartZoom === '6m' }" :aria-pressed="colChartZoom === '6m' ? 'true' : 'false'" @click="setTimelineZoom('col', '6m')">6M</button>
          <button type="button" class="stats-tool-btn tabular" :class="{ 'is-active': colChartZoom === '12m' }" :aria-pressed="colChartZoom === '12m' ? 'true' : 'false'" @click="setTimelineZoom('col', '12m')">12M</button>
          <button type="button" class="stats-tool-btn" :class="{ 'is-active': colChartZoom === 'all' }" :aria-pressed="colChartZoom === 'all' ? 'true' : 'false'" @click="setTimelineZoom('col', 'all')">All</button>
        </div>

        <div class="stats-tool-group ms-auto" role="group" aria-label="Collections chart type">
          <button type="button" class="stats-tool-btn" :class="{ 'is-active': colChartStyle === 'bar' }" :aria-pressed="colChartStyle === 'bar' ? 'true' : 'false'" @click="colChartStyle = 'bar'">Bar</button>
          <button type="button" class="stats-tool-btn" :class="{ 'is-active': colChartStyle === 'line' }" :aria-pressed="colChartStyle === 'line' ? 'true' : 'false'" @click="colChartStyle = 'line'">Line</button>
        </div>
      </div>

      <div v-if="selectedCollectionMonth" class="stats-chart-readout tabular mb-2">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <span class="fw-bold">{{ selectedCollectionMonth.fullLabel }}:</span>
            <span class="fw-bold ms-1">৳ {{ store.formatTaka(selectedCollectionMonth.amount) }}</span>
            <span
              v-if="selectedCollectionMonth.prevMonthDeltaPct !== null"
              class="badge badge-subtle border ms-1"
              :style="{ color: selectedCollectionMonth.prevMonthDeltaPct >= 0 ? 'var(--profit-ink)' : 'var(--danger-ink)' }"
            >
              {{ selectedCollectionMonth.prevMonthDeltaPct >= 0 ? '+' : '' }}{{ selectedCollectionMonth.prevMonthDeltaPct }}%
            </span>
          </div>
          <div class="small" style="color: var(--ink-muted);">
            {{ selectedCollectionMonth.count }} {{ selectedCollectionMonth.count === 1 ? 'payment' : 'payments' }}<template v-if="selectedCollectionMonth.profitCollected > 0"> · Est. profit ৳ {{ store.formatTaka(selectedCollectionMonth.profitCollected) }}</template>
          </div>
        </div>
      </div>

      <figure class="mb-2">
        <div
          ref="colViewportRef"
          class="stats-scroll-viewport"
          @scroll="onTimelineScroll('col')"
          @pointerdown="onTimelinePointerDown('col', $event)"
          @wheel="onTimelineWheel('col', $event)"
        >
          <div class="stats-scroll-inner" :style="{ width: colCanvasWidthCss }">
            <canvas ref="collectionsChartRef" role="img" aria-label="Scrollable monthly installment collections across past and current months"></canvas>
          </div>
        </div>
        <figcaption class="small mt-1 d-flex justify-content-between flex-wrap gap-1" style="color: var(--ink-muted);">
          <span>Swipe or drag left/right to browse history · tap any month for details.</span>
          <span v-if="store.businessStats.value.avgMonthlyCollectionNonZero > 0" class="tabular">Avg active month: ৳ {{ store.formatTaka(store.businessStats.value.avgMonthlyCollectionNonZero) }}</span>
        </figcaption>
      </figure>

      <div v-if="selectedCollectionMonth" class="stats-month-drilldown tabular">
        <div v-if="selectedCollectionMonth.payments.length === 0" class="p-2 text-center small" style="color: var(--ink-muted);">
          No payments recorded in {{ selectedCollectionMonth.fullLabel }}.
        </div>
        <div v-for="p in selectedCollectionMonth.payments" :key="p.id || (p.paymentDate + p.customerId)" class="stats-drill-row">
          <div class="min-w-0">
            <button type="button" class="btn btn-link btn-sm p-0 fw-bold text-decoration-none text-start" style="color: var(--ink);" @click="store.openDetailDialog(p.customerId)">
              {{ p.customerName }}
            </button>
            <div class="small text-truncate" style="color: var(--ink-muted);">
              {{ store.formatShortDate(p.paymentDate) }}<template v-if="p.product"> · {{ p.product }}</template>
            </div>
          </div>
          <div class="fw-bold flex-shrink-0" style="color: var(--profit-ink);">৳ {{ store.formatTaka(p.amount) }}</div>
        </div>
      </div>
    </div>

    <div class="ledger-card p-3">
      <div class="d-flex flex-wrap align-items-baseline justify-content-between gap-2 mb-2">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-calendar-check me-2" aria-hidden="true"></i>Expected EMI Inflows
        </h2>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span v-if="store.businessStats.value.overdueBacklog.amount > 0" class="status-pill status-overdue tabular">
            Backlog: ৳ {{ store.formatTaka(store.businessStats.value.overdueBacklog.amount) }}
          </span>
          <span class="small fw-semibold tabular" style="color: var(--accent-text);">
            {{ forVisibleMeta.rangeLabel || (store.businessStats.value.monthlyForecast[0].shortLabel + ' – ' + store.businessStats.value.monthlyForecast[5].fullLabel) }}: ৳ {{ store.formatTaka(forVisibleMeta.rangeLabel ? forVisibleMeta.dueTotal : store.businessStats.value.totalNext6MonthsExpected) }} due
          </span>
        </div>
      </div>

      <div class="stats-chart-toolbar mb-2">
        <div class="stats-tool-group" role="group" aria-label="Scroll EMI inflows timeline">
          <button type="button" class="stats-tool-btn" aria-label="Scroll forecast left to past months" :disabled="!forVisibleMeta.canLeft" @click="panTimeline('for', -1)">
            <i class="bi bi-chevron-left" aria-hidden="true"></i>
          </button>
          <button type="button" class="stats-tool-btn" @click="jumpTimelineToday('for', true)">Today</button>
          <button type="button" class="stats-tool-btn" aria-label="Scroll forecast right to future months" :disabled="!forVisibleMeta.canRight" @click="panTimeline('for', 1)">
            <i class="bi bi-chevron-right" aria-hidden="true"></i>
          </button>
        </div>

        <div class="stats-tool-group" role="group" aria-label="Forecast zoom window">
          <button type="button" class="stats-tool-btn tabular" :class="{ 'is-active': forChartZoom === '6m' }" :aria-pressed="forChartZoom === '6m' ? 'true' : 'false'" @click="setTimelineZoom('for', '6m')">6M</button>
          <button type="button" class="stats-tool-btn tabular" :class="{ 'is-active': forChartZoom === '12m' }" :aria-pressed="forChartZoom === '12m' ? 'true' : 'false'" @click="setTimelineZoom('for', '12m')">12M</button>
          <button type="button" class="stats-tool-btn" :class="{ 'is-active': forChartZoom === 'all' }" :aria-pressed="forChartZoom === 'all' ? 'true' : 'false'" @click="setTimelineZoom('for', 'all')">All</button>
        </div>

        <div class="stats-tool-group ms-auto" role="group" aria-label="Forecast chart type">
          <button type="button" class="stats-tool-btn" :class="{ 'is-active': forChartStyle === 'bar' }" :aria-pressed="forChartStyle === 'bar' ? 'true' : 'false'" @click="forChartStyle = 'bar'">Bar</button>
          <button type="button" class="stats-tool-btn" :class="{ 'is-active': forChartStyle === 'line' }" :aria-pressed="forChartStyle === 'line' ? 'true' : 'false'" @click="forChartStyle = 'line'">Line</button>
        </div>
      </div>

      <div v-if="selectedForecastMonth" class="stats-chart-readout tabular mb-2">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <span class="fw-bold">{{ selectedForecastMonth.fullLabel }}:</span>
            <span class="fw-bold ms-1" style="color: var(--accent-text);">৳ {{ store.formatTaka(selectedForecastMonth.expected) }} due</span>
          </div>
          <div class="small" style="color: var(--ink-muted);">
            Paid ৳ {{ store.formatTaka(selectedForecastMonth.paidAmount) }} / Scheduled ৳ {{ store.formatTaka(selectedForecastMonth.scheduledTotal) }} ·
            {{ selectedForecastMonth.installments }}/{{ selectedForecastMonth.totalInstallments }} unpaid<template v-if="selectedForecastMonth.collectionEfficiencyPct !== null"> · <strong>Efficiency {{ selectedForecastMonth.collectionEfficiencyPct }}%</strong></template>
          </div>
        </div>
      </div>

      <figure class="mb-2">
        <div
          ref="forViewportRef"
          class="stats-scroll-viewport"
          @scroll="onTimelineScroll('for')"
          @pointerdown="onTimelinePointerDown('for', $event)"
          @wheel="onTimelineWheel('for', $event)"
        >
          <div class="stats-scroll-inner" :style="{ width: forCanvasWidthCss }">
            <canvas ref="forecastChartRef" role="img" aria-label="Scrollable scheduled and expected EMI inflows across past and future months"></canvas>
          </div>
        </div>
        <figcaption class="small mt-1" style="color: var(--ink-muted);">
          Swipe left for past months (Paid/Overdue) or right for future EMI inflows.
        </figcaption>
      </figure>

      <div v-if="selectedForecastMonth" class="stats-month-drilldown tabular">
        <div v-if="selectedForecastMonth.items.length === 0" class="p-2 text-center small" style="color: var(--ink-muted);">
          No installments scheduled in {{ selectedForecastMonth.fullLabel }}.
        </div>
        <div v-for="(row, idx) in selectedForecastMonth.items" :key="row.customerId + '_' + row.dueDate + '_' + idx" class="stats-drill-row">
          <div class="min-w-0">
            <button type="button" class="btn btn-link btn-sm p-0 fw-bold text-decoration-none text-start" style="color: var(--ink);" @click="store.openDetailDialog(row.customerId)">
              {{ row.customerName }}
            </button>
            <div class="small text-truncate" style="color: var(--ink-muted);">
              {{ store.formatShortDate(row.dueDate) }}<template v-if="row.product"> · {{ row.product }}</template>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2 flex-shrink-0">
            <div class="text-end">
              <div class="fw-bold" :style="{ color: row.due > 0 ? (row.isOverdue ? 'var(--danger-ink)' : 'var(--ink)') : 'var(--profit-ink)' }">
                {{ row.due > 0 ? '৳ ' + store.formatTaka(row.due) : '৳ ' + store.formatTaka(row.paid) }}
              </div>
              <span
                class="status-pill"
                :class="row.due === 0 ? 'status-paid' : row.isOverdue ? 'status-overdue' : row.isDueToday ? 'status-soon' : 'status-upcoming'"
              >
                {{ row.due === 0 ? 'Paid' : row.isOverdue ? 'Overdue' : row.isDueToday ? 'Due today' : 'Due' }}
              </span>
            </div>
            <button v-if="row.due > 0" type="button" class="btn btn-sm btn-collect py-0 px-2" @click="store.openPaymentDialog(row.customerId)">
              Collect
            </button>
          </div>
        </div>
      </div>
    </div>
    </div>

    <div v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <h2 class="h6 fw-bold mb-0">
            <i class="bi bi-wallet2 me-2" aria-hidden="true"></i>Capital Deployed Over Time
          </h2>
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">
            <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Internal only
          </span>
        </div>
        <span class="badge badge-subtle border tabular" style="color: var(--accent-text);">
          Tied up: ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.unrecoveredBuyingCost) }}
        </span>
      </div>
      <figure class="mb-0">
        <div class="stats-chart-canvas-wrap stats-chart-canvas-trend">
          <canvas
            ref="capitalChartRef"
            role="img"
            aria-label="Monthly cash out for buying cost, cash back from down payments and EMIs, and cumulative capital tied up"
          ></canvas>
        </div>
        <figcaption class="small mt-1" style="color: var(--ink-muted);">
          Compares monthly cash spent on buy cost vs cash returned (down payments + EMIs) and running capital tied up in the market.
        </figcaption>
      </figure>
    </div>
  </div>
</template>

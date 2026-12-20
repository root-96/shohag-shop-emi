<script setup>
import { computed, nextTick, ref } from 'vue'
import Chart from 'chart.js/auto'
import { useAppStore } from '../../composables/useAppStore.js'
import { destroyChart, useChartLifecycle } from '../../composables/useChart.js'
import { getChartCommon } from '../../utils/chartHelpers.js'
import { formatCompactTaka, formatTaka } from '../../utils/format.js'

const store = useAppStore()
const investmentChartRef = ref(null)
const profitSplitChartRef = ref(null)
const proRataTrendChartRef = ref(null)
const dualProfitChartRef = ref(null)
const salesTrendChartRef = ref(null)

const showAdvancedBuying = ref(false)
const showEmiProgress = ref(false)
const hasBuyingPrice = computed(() => store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0)

let investmentChart = null
let profitSplitChart = null
let proRataTrendChart = null
let dualProfitChart = null
let salesTrendChart = null

function destroyCharts() {
  investmentChart = destroyChart(investmentChart)
  profitSplitChart = destroyChart(profitSplitChart)
  proRataTrendChart = destroyChart(proRataTrendChart)
  dualProfitChart = destroyChart(dualProfitChart)
  salesTrendChart = destroyChart(salesTrendChart)
}

function onAdvancedBuyingToggle(e) {
  showAdvancedBuying.value = Boolean(e?.target?.open)
  if (showAdvancedBuying.value) nextTick(() => renderProfitCharts(true))
  else dualProfitChart = destroyChart(dualProfitChart)
}

function onEmiProgressToggle(e) {
  showEmiProgress.value = Boolean(e?.target?.open)
  if (showEmiProgress.value) nextTick(() => renderProfitCharts(true))
  else {
    investmentChart = destroyChart(investmentChart)
    profitSplitChart = destroyChart(profitSplitChart)
    proRataTrendChart = destroyChart(proRataTrendChart)
  }
}

function renderProfitCharts(animate = true) {
  const stats = store.businessStats.value
  if (
    !store.isUnlocked.value ||
    store.activeTab.value !== 'stats' ||
    store.statsSubTab.value !== 'profit' ||
    !stats ||
    stats.totalCustomers === 0
  ) {
    destroyCharts()
    return
  }

  const cfg = getChartCommon(store.resolvedTheme.value === 'dark', animate)
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  const inv = stats.investmentSummary
  const bs = stats.buyingSummary
  const pb = stats.profitBreakdown
  const mcList = stats.monthlyCollections || []

  const salesTl = stats.salesProfitTimeline || []
  if (bs?.dealsWithBuyingPrice > 0 && salesTl.length > 0 && salesTrendChartRef.value?.isConnected) {
    salesTrendChart = destroyChart(salesTrendChart)
    salesTrendChart = new Chart(salesTrendChartRef.value, {
      type: 'bar',
      data: {
        labels: salesTl.map((m) => m.shortWithYear),
        datasets: [
          {
            label: 'Market Sale Profit',
            data: salesTl.map((m) => m.marketProfit || 0),
            backgroundColor: palette.accent,
            borderRadius: 4,
            stack: 'profit',
            yAxisID: 'y',
            order: 2
          },
          {
            label: 'EMI Charge Profit',
            data: salesTl.map((m) => m.emiProfit || 0),
            backgroundColor: palette.profit,
            borderRadius: 4,
            stack: 'profit',
            yAxisID: 'y',
            order: 2
          },
          {
            type: 'line',
            label: 'Buying Cost',
            data: salesTl.map((m) => m.buyingCost || 0),
            borderColor: palette.warn,
            backgroundColor: palette.warn,
            borderWidth: 2.25,
            pointRadius: 3.5,
            pointHoverRadius: 5,
            tension: 0.3,
            fill: false,
            yAxisID: 'y1',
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
                const row = idx >= 0 ? salesTl[idx] : null
                return row ? `${row.fullLabel}${row.isCurrentMonth ? ' (Current)' : ''}` : ''
              },
              label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
              footer(items) {
                const idx = items?.[0] ? items[0].dataIndex : -1
                const row = idx >= 0 ? salesTl[idx] : null
                if (!row) return ''
                return [
                  `Deals sold: ${row.dealsCount} (${row.buyTrackedCount} with buy price)`,
                  `Combined profit: ৳ ${formatTaka(row.combinedProfit)}`
                ]
              }
            }
          }
        },
        scales: {
          x: { stacked: true, grid: { display: false }, border: { color: palette.grid }, ticks: { color: palette.inkMuted, font: commonFont } },
          y: {
            stacked: true,
            beginAtZero: true,
            grid: { color: palette.grid },
            border: { display: false },
            ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
          },
          y1: {
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            border: { display: false },
            ticks: { color: palette.warn, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
          }
        }
      }
    })
  } else {
    salesTrendChart = destroyChart(salesTrendChart)
  }

  const dualDeals = (bs?.trueDealProfits || []).filter((d) => d.marketPrice > 0).slice(0, 8)
  if (showAdvancedBuying.value && dualDeals.length > 0 && dualProfitChartRef.value?.isConnected) {
    dualProfitChart = destroyChart(dualProfitChart)
    dualProfitChart = new Chart(dualProfitChartRef.value, {
      type: 'bar',
      data: {
        labels: dualDeals.map((d) => d.customerName),
        datasets: [
          {
            label: 'Market Sale Profit',
            data: dualDeals.map((d) => d.retailMargin || 0),
            backgroundColor: palette.accent,
            borderRadius: 4,
            barThickness: 18
          },
          {
            label: 'EMI Charge Profit',
            data: dualDeals.map((d) => d.emiChargeProfit || 0),
            backgroundColor: palette.profit,
            borderRadius: 4,
            barThickness: 18
          }
        ]
      },
      options: {
        indexAxis: 'y',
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
              label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.x)}` },
              footer(items) {
                const idx = items?.[0] ? items[0].dataIndex : -1
                const d = idx >= 0 ? dualDeals[idx] : null
                if (!d) return ''
                return [
                  `Buy Price: ৳ ${formatTaka(d.buyingPrice)} · Sell: ৳ ${formatTaka(d.totalSellPrice)}`,
                  `Combined Profit: ৳ ${formatTaka(d.trueExpectedProfit)} (ROI ${d.trueRoiPct >= 0 ? '+' : ''}${d.trueRoiPct}%)`
                ]
              }
            }
          }
        },
        scales: {
          x: {
            stacked: true,
            grid: { color: palette.grid },
            border: { display: false },
            ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
          },
          y: {
            stacked: true,
            grid: { display: false },
            border: { display: false },
            ticks: { color: palette.ink, font: { family: commonFont.family, size: 11, weight: '600' } }
          }
        }
      }
    })
  } else {
    dualProfitChart = destroyChart(dualProfitChart)
  }

  const shouldRenderEmiProgress = !bs?.dealsWithBuyingPrice || showEmiProgress.value
  if (shouldRenderEmiProgress && inv?.dealsWithMarketPrice > 0 && investmentChartRef.value?.isConnected) {
    investmentChart = destroyChart(investmentChart)
    investmentChart = new Chart(investmentChartRef.value, {
      type: 'bar',
      data: {
        labels: ['Cash Value Sold', 'Capital Invested', 'Cash Returned', 'Expected Return', 'Expected Profit'],
        datasets: [
          {
            label: 'Amount (BDT)',
            data: [
              inv.totalMarketPrice,
              inv.totalPrincipalInvested,
              inv.cashReturnedOnTracked,
              inv.totalExpectedReturn,
              inv.expectedProfit
            ],
            backgroundColor: [palette.slate, palette.warnBg, palette.profit, palette.accent, palette.teal],
            borderRadius: 6,
            barThickness: 20
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: animDuration },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...commonTooltip,
            callbacks: {
              label(ctx) { return ` ৳ ${formatTaka(ctx.parsed.x)}` }
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: palette.grid },
            border: { display: false },
            ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
          },
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: palette.ink, font: { family: commonFont.family, size: 11, weight: '600' } }
          }
        }
      }
    })
  } else {
    investmentChart = destroyChart(investmentChart)
  }

  if (shouldRenderEmiProgress && inv?.dealsWithMarketPrice > 0 && pb) {
    const activeProfitSegs = (pb.profitSegments || []).filter((seg) => seg.amount > 0)
    if (activeProfitSegs.length > 0 && profitSplitChartRef.value?.isConnected) {
      profitSplitChart = destroyChart(profitSplitChart)
      profitSplitChart = new Chart(profitSplitChartRef.value, {
        type: 'doughnut',
        data: {
          labels: activeProfitSegs.map((seg) => seg.label),
          datasets: [
            {
              data: activeProfitSegs.map((seg) => seg.amount),
              backgroundColor: activeProfitSegs.map((seg) => seg.color),
              borderWidth: 2,
              borderColor: palette.surface,
              hoverOffset: 5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '66%',
          animation: { duration: animDuration },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...commonTooltip,
              callbacks: {
                label(ctx) {
                  const seg = activeProfitSegs[ctx.dataIndex]
                  return ` ${seg.label}: ৳ ${formatTaka(seg.amount)} (${seg.pct}%)`
                }
              }
            }
          }
        }
      })
    } else {
      profitSplitChart = destroyChart(profitSplitChart)
    }

    if (proRataTrendChartRef.value?.isConnected) {
      proRataTrendChart = destroyChart(proRataTrendChart)
      proRataTrendChart = new Chart(proRataTrendChartRef.value, {
        type: 'bar',
        data: {
          labels: mcList.map((m) => m.shortLabel),
          datasets: [
            {
              label: 'Principal Recovered',
              data: mcList.map((m) => m.principalCollected || 0),
              backgroundColor: palette.accentSoft,
              borderColor: palette.accent,
              borderWidth: 1,
              borderRadius: 4,
              stack: 'emi',
              yAxisID: 'y',
              order: 2
            },
            {
              label: 'Pro-Rata Profit',
              data: mcList.map((m) => m.profitCollected || 0),
              backgroundColor: palette.profit,
              borderRadius: 4,
              stack: 'emi',
              yAxisID: 'y',
              order: 2
            },
            {
              type: 'line',
              label: 'Cumulative Profit',
              data: mcList.map((m) => m.cumulativeProfit || 0),
              borderColor: palette.teal,
              backgroundColor: palette.teal,
              borderWidth: 2.5,
              pointRadius: 3.5,
              pointHoverRadius: 5,
              tension: 0.32,
              fill: false,
              yAxisID: 'y1',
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
                  return idx >= 0 && mcList[idx] ? mcList[idx].fullLabel : ''
                },
                label(ctx) {
                  return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}`
                },
                footer(items) {
                  const idx = items?.[0] ? items[0].dataIndex : -1
                  const row = idx >= 0 ? mcList[idx] : null
                  if (!row) return ''
                  const trackedMonth = (row.principalCollected || 0) + (row.profitCollected || 0)
                  if (trackedMonth <= 0) return ''
                  const sharePct = Number(((row.profitCollected / trackedMonth) * 100).toFixed(1))
                  return `Profit share: ${sharePct}% of month's tracked EMI`
                }
              }
            }
          },
          scales: {
            x: { stacked: true, grid: { display: false }, border: { color: palette.grid }, ticks: { color: palette.inkMuted, font: commonFont } },
            y: {
              stacked: true,
              beginAtZero: true,
              grid: { color: palette.grid },
              border: { display: false },
              ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
            },
            y1: {
              position: 'right',
              beginAtZero: true,
              grid: { drawOnChartArea: false },
              border: { display: false },
              ticks: { color: palette.teal, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
            }
          }
        }
      })
    }
  } else {
    profitSplitChart = destroyChart(profitSplitChart)
    proRataTrendChart = destroyChart(proRataTrendChart)
  }
}

useChartLifecycle(
  () => [
    store.activeTab.value,
    store.statsSubTab.value,
    store.isUnlocked.value,
    store.businessStats.value,
    store.resolvedTheme.value
  ],
  renderProfitCharts,
  destroyCharts
)
</script>

<template>
  <div role="tabpanel" aria-labelledby="stats-subtab-profit">
    <div class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-bag-check me-2" aria-hidden="true"></i>Actual Buying Cost &amp; True Profit
        </h2>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">
            <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Internal only
          </span>
          <span v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="badge badge-subtle border tabular" style="color: var(--profit-ink);">
            True ROI +{{ store.businessStats.value.buyingSummary.trueRoiPct }}%
          </span>
          <span v-if="store.businessStats.value.buyingSummary.missingBuyingPriceCount > 0" class="badge badge-subtle border tabular" style="color: var(--warn-ink);">
            {{ store.businessStats.value.buyingSummary.dealsWithBuyingPrice }}/{{ store.businessStats.value.totalCustomers }} tracked
          </span>
        </div>
      </div>

      <div v-if="store.businessStats.value.buyingSummary.missingBuyingPriceCount > 0" class="missing-cost-banner mb-3" role="status">
        <div class="min-w-0">
          <div class="small mb-1">
            <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true"></i>
            <strong>{{ store.businessStats.value.buyingSummary.missingBuyingPriceCount }}</strong>
            past {{ store.businessStats.value.buyingSummary.missingBuyingPriceCount === 1 ? 'deal is' : 'deals are' }} missing buying price:
          </div>
          <div class="d-flex flex-wrap gap-1">
            <button
              v-for="mc in store.businessStats.value.buyingSummary.missingBuyingPriceCustomers.slice(0, 8)"
              :key="mc.customerId"
              type="button"
              class="missing-cost-chip"
              @click="store.openEditCustomerById(mc.customerId, true)"
            >
              <i class="bi bi-pencil me-1" aria-hidden="true"></i>{{ mc.customerName }}
            </button>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-warning fw-semibold flex-shrink-0" @click="store.openNextMissingBuyingPrice">
          Fill next
        </button>
      </div>

      <div v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice === 0" class="small" style="color: var(--ink-muted);">
        Add <strong>Buying price</strong> on customer entries to track true capital outlaid, actual product margin, EMI profit, and net break-even. Never shown on customer passbooks.
      </div>

      <template v-else>
        <div class="stats-three-grid tabular mb-3">
          <div class="stats-invest-tile is-accent">
            <div class="stats-kpi-label">Profit at market sale price</div>
            <div
              class="fs-4 fw-bold"
              :style="{ color: store.businessStats.value.buyingSummary.totalRetailMargin >= 0 ? 'var(--accent-text)' : 'var(--danger-ink)' }"
            >
              ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalRetailMargin) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              <strong>{{ store.businessStats.value.buyingSummary.retailMarginSharePct }}%</strong> of profit ·
              {{ store.businessStats.value.buyingSummary.retailMarginOnCostPct >= 0 ? '+' : '' }}{{ store.businessStats.value.buyingSummary.retailMarginOnCostPct }}% on buy
            </div>
            <div v-if="store.businessStats.value.buyingSummary.dealsWithBothBuyAndMarket > 0" class="small" style="color: var(--ink-muted);">
              Avg ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.avgMarketProfit) }}/deal
            </div>
          </div>

          <div class="stats-invest-tile is-profit">
            <div class="stats-kpi-label">Profit by EMI charge</div>
            <div class="fs-4 fw-bold" style="color: var(--profit-ink);">
              ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalEmiChargeOnBuying) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              <strong>{{ store.businessStats.value.buyingSummary.emiChargeSharePct }}%</strong> of profit ·
              +{{ store.businessStats.value.buyingSummary.emiChargeOnCostPct }}% on buy
            </div>
            <div v-if="store.businessStats.value.buyingSummary.dealsWithBothBuyAndMarket > 0" class="small" style="color: var(--ink-muted);">
              Avg ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.avgEmiProfit) }}/deal
            </div>
          </div>

          <div class="stats-invest-tile is-teal">
            <div class="stats-kpi-label">Combined total profit</div>
            <div
              class="fs-4 fw-bold"
              :style="{ color: store.businessStats.value.buyingSummary.totalTrueExpectedProfit >= 0 ? 'light-dark(#0F766E, #5EEAD4)' : 'var(--danger-ink)' }"
            >
              ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalTrueExpectedProfit) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              <strong>{{ store.businessStats.value.buyingSummary.trueRoiPct >= 0 ? '+' : '' }}{{ store.businessStats.value.buyingSummary.trueRoiPct }}% ROI</strong> ·
              {{ store.businessStats.value.buyingSummary.netMarginOnSalePct }}% net margin
            </div>
            <div class="small" style="color: var(--ink-muted);">
              Avg ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.avgCombinedProfit) }}/deal · +{{ store.businessStats.value.buyingSummary.combinedMarkupOnCostPct }}% on buy
            </div>
          </div>
        </div>

        <template v-if="store.businessStats.value.buyingSummary.trueProfitMixSegments.length > 0">
          <div
            class="stats-book-bar mb-2"
            role="img"
            :aria-label="'Combined profit mix: Market sale profit ' + store.businessStats.value.buyingSummary.retailMarginSharePct + '%, EMI charge profit ' + store.businessStats.value.buyingSummary.emiChargeSharePct + '%'"
          >
            <div
              v-for="seg in store.businessStats.value.buyingSummary.trueProfitMixSegments"
              :key="seg.key"
              class="stats-book-seg"
              :style="{ width: seg.widthPct + '%', backgroundColor: seg.color }"
            ></div>
          </div>
          <dl class="stats-book-legend tabular mb-3">
            <div v-for="seg in store.businessStats.value.buyingSummary.trueProfitMixSegments" :key="seg.key" class="stats-book-legend-item">
              <dt class="stats-legend-dt">
                <span class="stats-swatch" :style="{ backgroundColor: seg.color }" aria-hidden="true"></span>
                <span>{{ seg.label }}</span>
              </dt>
              <dd class="stats-legend-dd mb-0">৳ {{ store.formatTaka(seg.amount) }} ({{ seg.pct }}%)</dd>
            </div>
          </dl>
        </template>

        <details class="stats-explain-details mb-3">
          <summary>
            <i class="bi bi-info-circle me-1" aria-hidden="true"></i>How these profit numbers work
          </summary>
          <div class="small mt-2" style="color: var(--ink-muted);">
            <strong>Market sale profit:</strong> Market price − Buy price (retail margin).<br>
            <strong>EMI charge profit:</strong> Extra charged above the cash market price for installments.<br>
            <strong>Combined total profit:</strong> (Down payment + Total EMI due) − Buy price.<br>
            <strong>Pro-rata earned:</strong> Profit share of cash received so far (Down + EMIs).<br>
            <strong>Realized:</strong> Profit counted only after a deal's cash received exceeds its buy price.<br>
            <strong>True ROI:</strong> Combined profit ÷ Net capital outlaid (Buy price − Down payment).
          </div>
        </details>

        <div v-if="store.businessStats.value.buyingSummary.lossDealsCount > 0" class="alert alert-danger py-2 small mb-3">
          <i class="bi bi-exclamation-octagon me-1" aria-hidden="true"></i>
          <strong>{{ store.businessStats.value.buyingSummary.lossDealsCount }}</strong>
          {{ store.businessStats.value.buyingSummary.lossDealsCount === 1 ? 'deal has' : 'deals have' }} a negative market margin or combined profit. Review below.
        </div>

        <figure v-if="store.businessStats.value.salesProfitTimeline.length > 0" class="mb-3 p-3 rounded-3" style="background: var(--surface-subtle); border: 1px solid var(--line);">
          <div class="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-2">
            <h3 class="small fw-bold mb-0">
              <i class="bi bi-bar-chart-line me-1" aria-hidden="true"></i>Monthly Sales &amp; Profit Trend
            </h3>
            <span class="small" style="color: var(--ink-muted);">Profit booked by sale month vs buy cost</span>
          </div>
          <div class="stats-chart-canvas-wrap stats-chart-canvas-trend">
            <canvas
              ref="salesTrendChartRef"
              role="img"
              aria-label="Monthly market sale profit, EMI charge profit, and buying cost grouped by sale month"
            ></canvas>
          </div>
        </figure>

        <div v-if="store.businessStats.value.buyingSummary.trueDealProfits.length > 0" class="table-wrap mobile-cards stats-deal-table-wrap mb-3">
          <table class="table table-sm table-hover align-middle mb-0 small">
            <caption class="visually-hidden">Per-deal buy price, market sale profit, EMI charge profit, and combined total profit</caption>
            <thead>
              <tr>
                <th scope="col">Customer / Item</th>
                <th scope="col" class="text-end">Buy Price</th>
                <th scope="col" class="text-end">Market Profit</th>
                <th scope="col" class="text-end">EMI Profit</th>
                <th scope="col" class="text-end">Combined</th>
                <th scope="col" class="text-end">True ROI</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in store.businessStats.value.buyingSummary.trueDealProfits" :key="'bp_' + d.customerId">
                <th scope="row" class="fw-semibold">
                  <button
                    type="button"
                    class="btn btn-link p-0 text-start fw-bold text-decoration-none"
                    style="color: var(--ink);"
                    @click="store.openDetailDialog(d.customerId)"
                  >
                    {{ d.customerName }}
                  </button>
                  <div class="small fw-normal" style="color: var(--ink-muted);">{{ d.product }}</div>
                  <div v-if="d.marketPrice > 0" class="stats-mini-split-bar" :title="'Market ' + d.marketProfitSharePct + '% / EMI ' + d.emiProfitSharePct + '%'">
                    <div :style="{ width: d.marketProfitSharePct + '%', backgroundColor: '#0284C7' }"></div>
                    <div :style="{ width: d.emiProfitSharePct + '%', backgroundColor: '#16A34A' }"></div>
                  </div>
                </th>
                <td data-label="Buy Price" class="text-end tabular">
                  ৳ {{ store.formatTaka(d.buyingPrice) }}
                  <div v-if="d.marketPrice > 0" class="small" style="color: var(--ink-muted);">Mkt ৳ {{ store.formatTaka(d.marketPrice) }}</div>
                </td>
                <td data-label="Market Profit" class="text-end tabular" :style="{ color: d.retailMargin === null ? 'var(--ink-muted)' : d.retailMargin >= 0 ? 'var(--accent-text)' : 'var(--danger-ink)' }">
                  <template v-if="d.retailMargin !== null">
                    <span class="fw-semibold">৳ {{ store.formatTaka(d.retailMargin) }}</span>
                    <div class="small" style="color: var(--ink-muted);">{{ d.marketProfitSharePct }}%</div>
                  </template>
                  <template v-else>—</template>
                </td>
                <td data-label="EMI Profit" class="text-end tabular" :style="{ color: d.emiChargeProfit === null ? 'var(--ink-muted)' : 'var(--profit-ink)' }">
                  <template v-if="d.emiChargeProfit !== null">
                    <span class="fw-semibold">৳ {{ store.formatTaka(d.emiChargeProfit) }}</span>
                    <div class="small" style="color: var(--ink-muted);">{{ d.emiProfitSharePct }}%</div>
                  </template>
                  <template v-else>—</template>
                </td>
                <td data-label="Combined" class="text-end tabular">
                  <strong :style="{ color: d.trueExpectedProfit >= 0 ? 'var(--ink)' : 'var(--danger-ink)' }">
                    ৳ {{ store.formatTaka(d.trueExpectedProfit) }}
                  </strong>
                  <div class="small" :style="{ color: d.isBuyingCostRecovered ? 'var(--profit-ink)' : 'var(--ink-muted)' }">
                    {{ d.isBuyingCostRecovered ? 'Cost recovered' : d.earnedPct + '% earned' }}
                  </div>
                </td>
                <td data-label="True ROI" class="text-end tabular fw-semibold" :style="{ color: d.trueRoiPct >= 0 ? 'var(--profit-ink)' : 'var(--danger-ink)' }">
                  {{ d.trueRoiPct >= 0 ? '+' : '' }}{{ d.trueRoiPct }}%
                  <div class="small fw-normal" style="color: var(--ink-muted);">{{ d.netMarginPct }}% mgn</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <details class="stats-advanced-inner" @toggle="onAdvancedBuyingToggle">
          <summary>
            <span><i class="bi bi-sliders2 me-2" aria-hidden="true"></i>Cost Recovery &amp; Per-Deal Chart (Advanced)</span>
            <i class="bi bi-chevron-down stats-adv-chevron" aria-hidden="true"></i>
          </summary>
          <div class="stats-advanced-body">
            <div class="stats-invest-grid tabular mb-3">
              <div class="stats-invest-tile">
                <div class="stats-kpi-label">Total buying cost</div>
                <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalBuyingCost) }}</div>
                <div class="small" style="color: var(--ink-muted);">
                  Avg ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.avgBuyingCost) }}/deal · {{ store.businessStats.value.buyingSummary.dealsWithBuyingPrice }}/{{ store.businessStats.value.totalCustomers }} tracked
                </div>
              </div>

              <div class="stats-invest-tile">
                <div class="stats-kpi-label">Net capital outlaid</div>
                <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.netCapitalOutlaid) }}</div>
                <div class="small" style="color: var(--ink-muted);">Buying cost − Down payments</div>
              </div>

              <div class="stats-invest-tile" :class="store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0 ? 'is-warn' : 'is-profit'">
                <div class="stats-kpi-label">
                  {{ store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0 ? 'Cost still unrecovered' : 'Net profit above buy cost' }}
                </div>
                <div
                  class="fs-5 fw-bold"
                  :style="{ color: store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0 ? 'var(--warn-ink)' : 'var(--profit-ink)' }"
                >
                  ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0 ? store.businessStats.value.buyingSummary.unrecoveredBuyingCost : store.businessStats.value.buyingSummary.realizedTrueProfit) }}
                </div>
                <div class="small" style="color: var(--ink-muted);">
                  <template v-if="store.businessStats.value.buyingSummary.projectedTrueBreakEven">
                    Est. break-even ~{{ store.businessStats.value.buyingSummary.projectedTrueBreakEven.months }}m ({{ store.businessStats.value.buyingSummary.projectedTrueBreakEven.targetLabel }})
                  </template>
                  <template v-else-if="store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0">
                    {{ store.businessStats.value.buyingSummary.buyingCostRecoveredPct }}% of buying cost recovered
                  </template>
                  <template v-else>All buying cost recovered</template>
                </div>
              </div>

              <div class="stats-invest-tile" :class="store.businessStats.value.buyingSummary.overdueTrueProfitAtRisk > 0 ? 'is-warn' : 'is-profit'">
                <div class="stats-kpi-label">Pro-rata combined profit earned</div>
                <div class="fs-5 fw-bold" style="color: var(--profit-ink);">
                  ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.proRataTrueProfitEarned) }}
                </div>
                <div class="small" style="color: var(--ink-muted);">
                  {{ store.businessStats.value.buyingSummary.proRataTrueEarnedPct }}% earned · Realized ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.perDealRealizedTrueProfit) }}<template v-if="store.businessStats.value.buyingSummary.overdueTrueProfitAtRisk > 0"> · ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.overdueTrueProfitAtRisk) }} at risk</template>
                </div>
              </div>
            </div>

            <div class="stats-recovery-wrap tabular mb-3">
              <div class="d-flex justify-content-between align-items-baseline gap-2 small mb-1 flex-wrap">
                <span class="fw-semibold">Buying cost recovery (internal)</span>
                <span style="color: var(--ink-muted);">
                  <strong>{{ store.businessStats.value.buyingSummary.buyingCostRecoveredPct }}%</strong>
                  (৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.buyingTrackedReturned) }} / ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalBuyingCost) }})
                </span>
              </div>
              <div
                class="stats-recovery-bar"
                role="img"
                :aria-label="'Buying cost recovery ' + store.businessStats.value.buyingSummary.buyingCostRecoveredPct + '% of ৳ ' + store.formatTaka(store.businessStats.value.buyingSummary.totalBuyingCost)"
              >
                <div class="stats-recovery-fill" :style="{ width: store.businessStats.value.buyingSummary.buyingCostRecoveredPct + '%' }"></div>
              </div>
            </div>

            <figure v-if="showAdvancedBuying && store.businessStats.value.buyingSummary.dealsWithBothBuyAndMarket > 0" class="mb-0">
              <h3 class="small fw-bold mb-2">
                <i class="bi bi-bar-chart-steps me-1" aria-hidden="true"></i>Market Sale Profit vs EMI Charge Profit by Deal
              </h3>
              <div class="stats-chart-canvas-wrap" :style="{ height: Math.max(180, Math.min(8, store.businessStats.value.buyingSummary.dealsWithBothBuyAndMarket) * 38 + 48) + 'px' }">
                <canvas
                  ref="dualProfitChartRef"
                  role="img"
                  aria-label="Stacked comparison of market sale profit and EMI charge profit for each tracked deal"
                ></canvas>
              </div>
            </figure>
          </div>
        </details>
      </template>
    </div>

    <component
      :is="hasBuyingPrice ? 'details' : 'div'"
      :class="hasBuyingPrice ? 'stats-advanced-details mb-3' : 'ledger-card p-3 mb-3'"
      v-on="hasBuyingPrice ? { toggle: onEmiProgressToggle } : {}"
    >
      <summary v-if="hasBuyingPrice">
        <span class="d-flex flex-wrap align-items-center gap-2">
          <span><i class="bi bi-graph-up-arrow me-2" aria-hidden="true"></i>EMI Charge Collection Progress (Market-Price Model)</span>
          <span v-if="store.businessStats.value.buyingSummary.missingBuyingPriceCount > 0" class="badge badge-subtle border tabular small fw-normal" style="color: var(--ink-muted);">
            All {{ store.businessStats.value.investmentSummary.dealsWithMarketPrice }} market-priced deals
          </span>
        </span>
        <i class="bi bi-chevron-down stats-adv-chevron flex-shrink-0" aria-hidden="true"></i>
      </summary>
      <div v-else class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-graph-up-arrow me-2" aria-hidden="true"></i>EMI Charge Collection Progress (Market-Price Model)
        </h2>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">All-time portfolio</span>
          <span v-if="store.businessStats.value.investmentSummary.dealsWithMarketPrice > 0" class="badge badge-subtle border tabular" style="color: var(--accent-text);">
            EMI ROI +{{ store.businessStats.value.investmentSummary.roiPct }}%
          </span>
          <span v-if="store.businessStats.value.investmentSummary.missingMarketPriceCount > 0" class="badge badge-subtle border tabular" style="color: var(--ink-muted);">
            {{ store.businessStats.value.investmentSummary.dealsWithMarketPrice }}/{{ store.businessStats.value.totalCustomers }} deals with market price
          </span>
        </div>
      </div>

      <div v-if="!hasBuyingPrice || showEmiProgress" :class="{ 'stats-advanced-body': hasBuyingPrice }">
        <p v-if="hasBuyingPrice && store.businessStats.value.buyingSummary.missingBuyingPriceCount > 0" class="small mb-3" style="color: var(--ink-muted);">
          Tracks EMI charge collection across all {{ store.businessStats.value.investmentSummary.dealsWithMarketPrice }} deals with market price (buy-price profit above covers {{ store.businessStats.value.buyingSummary.dealsWithBuyingPrice }}/{{ store.businessStats.value.totalCustomers }} tracked deals).
        </p>

      <div v-if="store.businessStats.value.investmentSummary.dealsWithMarketPrice === 0" class="row g-2 tabular">
        <div class="col-12 col-sm-5">
          <div class="stats-invest-tile is-profit h-100">
            <div class="stats-kpi-label">Total cash returned so far</div>
            <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.totalCashReturnedAll) }}</div>
            <div class="small" style="color: var(--ink-muted);">
              Down ৳ {{ store.formatTaka(store.businessStats.value.totalDownPayment) }} + EMI ৳ {{ store.formatTaka(store.businessStats.value.totalCollected) }}
            </div>
          </div>
        </div>
        <div class="col-12 col-sm-7">
          <div class="stats-invest-tile h-100 d-flex align-items-center">
            <div class="small" style="color: var(--ink-muted);">
              Add <strong>Market Price</strong> on customer deals (or import from the Calculator app) to track Capital Invested, Unrecovered Cost, Net Profit &amp; ROI%.
            </div>
          </div>
        </div>
      </div>

      <template v-else>
        <div class="stats-invest-grid tabular mb-3">
          <div class="stats-invest-tile">
            <div class="stats-kpi-label">Cash value sold</div>
            <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.totalMarketPrice) }}</div>
            <div class="small" style="color: var(--ink-muted);">
              {{ store.businessStats.value.investmentSummary.dealsWithMarketPrice }}
              tracked {{ store.businessStats.value.investmentSummary.dealsWithMarketPrice === 1 ? 'deal' : 'deals' }}
            </div>
          </div>

          <div class="stats-invest-tile">
            <div class="stats-kpi-label">Capital invested</div>
            <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.totalPrincipalInvested) }}</div>
            <div class="small" style="color: var(--ink-muted);">Market price − Down</div>
          </div>

          <div class="stats-invest-tile is-profit">
            <div class="stats-kpi-label">Cash returned so far</div>
            <div class="fs-5 fw-bold" style="color: var(--profit-ink);">
              ৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.cashReturnedOnTracked) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              Down ৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.trackedDownPayment) }} + EMI ৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.trackedCollected) }}
            </div>
          </div>

          <div class="stats-invest-tile" :class="store.businessStats.value.investmentSummary.unrecoveredCapital > 0 ? 'is-warn' : 'is-profit'">
            <div class="stats-kpi-label">
              {{ store.businessStats.value.investmentSummary.unrecoveredCapital > 0 ? 'Capital still out' : 'Net portfolio profit' }}
            </div>
            <div
              class="fs-5 fw-bold"
              :style="{ color: store.businessStats.value.investmentSummary.unrecoveredCapital > 0 ? 'var(--warn-ink)' : 'var(--profit-ink)' }"
            >
              ৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.unrecoveredCapital > 0 ? store.businessStats.value.investmentSummary.unrecoveredCapital : store.businessStats.value.investmentSummary.realizedProfit) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              <template v-if="store.businessStats.value.investmentSummary.projectedBreakEven">
                Est. break-even ~{{ store.businessStats.value.investmentSummary.projectedBreakEven.months }}m ({{ store.businessStats.value.investmentSummary.projectedBreakEven.targetLabel }})
              </template>
              <template v-else-if="store.businessStats.value.investmentSummary.unrecoveredCapital > 0">
                {{ store.businessStats.value.investmentSummary.capitalRecoveredPct }}% of product cash value recovered
              </template>
              <template v-else>All invested capital recovered</template>
            </div>
          </div>
        </div>

        <div class="stats-recovery-wrap tabular">
          <div class="d-flex justify-content-between align-items-baseline gap-2 small mb-1 flex-wrap">
            <span class="fw-semibold">Capital recovery</span>
            <span style="color: var(--ink-muted);">
              <strong>{{ store.businessStats.value.investmentSummary.capitalRecoveredPct }}%</strong>
              (৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.cashReturnedOnTracked) }} / ৳ {{ store.formatTaka(store.businessStats.value.investmentSummary.totalMarketPrice) }})
            </span>
          </div>
          <div
            class="stats-recovery-bar"
            role="img"
            :aria-label="'Capital recovery ' + store.businessStats.value.investmentSummary.capitalRecoveredPct + '% of ৳ ' + store.formatTaka(store.businessStats.value.investmentSummary.totalMarketPrice)"
          >
            <div class="stats-recovery-fill" :style="{ width: store.businessStats.value.investmentSummary.capitalRecoveredPct + '%' }"></div>
          </div>
        </div>

        <figure class="mb-0 mt-3">
          <div class="stats-chart-canvas-wrap stats-chart-canvas-invest">
            <canvas
              ref="investmentChartRef"
              role="img"
              aria-label="Comparison of cash value sold, capital invested, cash returned so far, expected total return, and expected EMI profit"
            ></canvas>
          </div>
          <figcaption class="small mt-1" style="color: var(--ink-muted);">
            Compares product cash value, financed capital, cash already collected (down + EMI), and projected full return.
          </figcaption>
        </figure>

        <hr class="my-3">

        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <h3 class="h6 fw-bold mb-0">
            <i class="bi bi-piggy-bank me-2" aria-hidden="true"></i>Profit Breakdown &amp; Earned Return
          </h3>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <span class="badge badge-subtle border tabular" style="color: var(--profit-ink);">
              {{ store.businessStats.value.profitBreakdown.profitShareOfEmiPct }}% avg EMI profit share
            </span>
            <span class="badge badge-subtle border tabular" style="color: var(--accent-text);">
              6m profit: ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.totalLast6MonthsProfit) }}
            </span>
          </div>
        </div>

        <details class="stats-explain-details mb-3">
          <summary>
            <i class="bi bi-info-circle me-1" aria-hidden="true"></i>How profit is calculated
          </summary>
          <div class="small mt-2" style="color: var(--ink-muted);">
            <strong>Pro-rata earned:</strong> Assumes every ৳ 1 of EMI collected carries an equal share of that deal's EMI profit.<br>
            <strong>Realized (cost-recovered):</strong> Counts profit only after a deal's Down Payment + EMIs collected exceed its Cash Market Price.
          </div>
        </details>

        <div class="stats-profit-grid tabular mb-3">
          <div class="stats-invest-tile is-accent">
            <div class="stats-kpi-label">Total expected profit</div>
            <div class="fs-5 fw-bold" style="color: var(--accent-text);">
              ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.expectedProfit) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              +{{ store.businessStats.value.investmentSummary.roiPct }}% ROI · +{{ store.businessStats.value.investmentSummary.marginOnCashValuePct }}% on cash value
            </div>
          </div>

          <div class="stats-invest-tile is-profit">
            <div class="stats-kpi-label">Pro-rata profit earned</div>
            <div class="fs-5 fw-bold" style="color: var(--profit-ink);">
              ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.proRataProfitEarned) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              {{ store.businessStats.value.profitBreakdown.proRataEarnedPct }}% earned · ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.profitPerThousandEmi) }} per ৳ 1,000 EMI
            </div>
          </div>

          <div class="stats-invest-tile is-teal">
            <div class="stats-kpi-label">Realized (cost-recovered)</div>
            <div class="fs-5 fw-bold" style="color: light-dark(#0F766E, #5EEAD4);">
              ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.costFirstRealizedProfit) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              {{ store.businessStats.value.profitBreakdown.costFirstRealizedPct }}% · above cash cost on {{ store.businessStats.value.investmentSummary.profitableDealsCount }}
              {{ store.businessStats.value.investmentSummary.profitableDealsCount === 1 ? 'deal' : 'deals' }}
            </div>
          </div>

          <div class="stats-invest-tile" :class="{ 'is-warn': store.businessStats.value.profitBreakdown.overdueProfitAtRisk > 0 }">
            <div class="stats-kpi-label">Pending profit in dues</div>
            <div
              class="fs-5 fw-bold"
              :style="{ color: store.businessStats.value.profitBreakdown.overdueProfitAtRisk > 0 ? 'var(--warn-ink)' : 'var(--ink)' }"
            >
              ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.pendingProfit) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              {{ store.businessStats.value.profitBreakdown.pendingProfitPct }}% remaining<template v-if="store.businessStats.value.profitBreakdown.overdueProfitAtRisk > 0"> · ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.overdueProfitAtRisk) }} in overdue EMIs</template>
            </div>
          </div>
        </div>

        <div
          class="stats-book-bar mb-2"
          role="img"
          :aria-label="'Profit pipeline breakdown of ৳ ' + store.formatTaka(store.businessStats.value.profitBreakdown.expectedProfit)"
        >
          <div
            v-for="seg in store.businessStats.value.profitBreakdown.profitSegments"
            v-show="seg.amount > 0"
            :key="seg.key"
            class="stats-book-seg"
            :style="{ width: seg.widthPct + '%', backgroundColor: seg.color }"
          ></div>
        </div>

        <dl class="stats-book-legend tabular mb-3">
          <div v-for="seg in store.businessStats.value.profitBreakdown.profitSegments" :key="seg.key" class="stats-book-legend-item">
            <dt class="stats-legend-dt">
              <span class="stats-swatch" :style="{ backgroundColor: seg.color }" aria-hidden="true"></span>
              <span>{{ seg.label }}</span>
            </dt>
            <dd class="stats-legend-dd mb-0">৳ {{ store.formatTaka(seg.amount) }} ({{ seg.pct }}%)</dd>
          </div>
        </dl>

        <div class="stats-profit-charts-grid mb-3">
          <div class="stats-profit-pane d-flex flex-column">
            <div class="d-flex justify-content-between align-items-baseline gap-2 mb-2">
              <h4 class="small fw-bold mb-0">Earned vs Pending Profit</h4>
              <span class="small tabular" style="color: var(--ink-muted);">৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.expectedProfit) }}</span>
            </div>
            <div class="stats-profit-donut-wrap my-auto">
              <canvas
                ref="profitSplitChartRef"
                role="img"
                aria-label="Breakdown of realized, pro-rata earned, on-track pending, and overdue-risk EMI profit"
              ></canvas>
              <div class="stats-donut-center">
                <div class="fs-5 fw-bold lh-1 tabular">{{ store.businessStats.value.profitBreakdown.proRataEarnedPct }}%</div>
                <div class="small lh-sm" style="color: var(--ink-muted);">earned</div>
              </div>
            </div>
          </div>

          <div class="stats-profit-pane">
            <div class="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-2">
              <h4 class="small fw-bold mb-0">Pro-Rata Profit Collected (6m)</h4>
              <span class="small" style="color: var(--ink-muted);">Principal vs profit per month + cumulative profit curve</span>
            </div>
            <figure class="mb-0">
              <div class="stats-chart-canvas-wrap stats-chart-canvas-trend">
                <canvas
                  ref="proRataTrendChartRef"
                  role="img"
                  aria-label="Monthly principal recovered versus pro-rata EMI profit collected with cumulative profit curve over the last 6 months"
                ></canvas>
              </div>
            </figure>
          </div>
        </div>

        <div v-if="store.businessStats.value.profitBreakdown.dealProfits.length > 0" class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0 small">
            <caption class="visually-hidden">Top deals by expected EMI profit</caption>
            <thead>
              <tr>
                <th scope="col">Customer / Item</th>
                <th scope="col" class="text-end">Expected Profit</th>
                <th scope="col" class="text-end">Pro-Rata Earned</th>
                <th scope="col">Status</th>
                <th scope="col" class="text-end">ROI</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in store.businessStats.value.profitBreakdown.dealProfits" :key="d.customerId">
                <th scope="row" class="fw-semibold">
                  <button
                    type="button"
                    class="btn btn-link p-0 text-start fw-bold text-decoration-none"
                    style="color: var(--ink);"
                    @click="store.openDetailDialog(d.customerId)"
                  >
                    {{ d.customerName }}
                  </button>
                  <div class="small fw-normal" style="color: var(--ink-muted);">{{ d.product }}</div>
                  <div v-if="d.buyingPrice > 0" class="small fw-normal tabular" style="color: var(--ink-muted);">
                    Cost ৳ {{ store.formatTaka(d.buyingPrice) }} · True profit
                    <strong :style="{ color: d.trueExpectedProfit >= 0 ? 'var(--profit-ink)' : 'var(--danger-ink)' }">
                      ৳ {{ store.formatTaka(d.trueExpectedProfit) }}
                    </strong>
                  </div>
                  <button
                    v-else
                    type="button"
                    class="missing-cost-chip mt-1"
                    @click="store.openEditCustomerById(d.customerId, true)"
                  >
                    <i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>Missing cost
                  </button>
                </th>
                <td class="text-end tabular fw-bold">৳ {{ store.formatTaka(d.expectedProfit) }}</td>
                <td class="text-end tabular">
                  ৳ {{ store.formatTaka(d.proRataEarned) }}
                  <span style="color: var(--ink-muted);">({{ d.earnedPct }}%)</span>
                </td>
                <td>
                  <span class="status-pill" :class="d.isCostRecovered ? 'status-paid' : 'status-upcoming'">
                    {{ d.isCostRecovered ? 'Realized' : 'Recovering' }}
                  </span>
                </td>
                <td class="text-end tabular fw-semibold" style="color: var(--accent-text);">+{{ d.roiPct }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      </div>
    </component>
  </div>
</template>

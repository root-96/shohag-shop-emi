<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Chart from 'chart.js/auto'
import { useAppStore } from '../../composables/useAppStore.js'
import { getChartCommon } from '../../utils/chartHelpers.js'
import { formatCompactTaka, formatTaka } from '../../utils/format.js'

const store = useAppStore()
const investmentChartRef = ref(null)
const profitSplitChartRef = ref(null)
const proRataTrendChartRef = ref(null)

let investmentChart = null
let profitSplitChart = null
let proRataTrendChart = null

function destroyCharts() {
  if (investmentChart) { try { investmentChart.destroy() } catch {} investmentChart = null }
  if (profitSplitChart) { try { profitSplitChart.destroy() } catch {} profitSplitChart = null }
  if (proRataTrendChart) { try { proRataTrendChart.destroy() } catch {} proRataTrendChart = null }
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
  const pb = stats.profitBreakdown
  const mcList = stats.monthlyCollections || []

  if (inv?.dealsWithMarketPrice > 0 && investmentChartRef.value?.isConnected) {
    if (investmentChart) { try { investmentChart.destroy() } catch {} }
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
  } else if (investmentChart) {
    try { investmentChart.destroy() } catch {}
    investmentChart = null
  }

  if (inv?.dealsWithMarketPrice > 0 && pb) {
    const activeProfitSegs = (pb.profitSegments || []).filter((seg) => seg.amount > 0)
    if (activeProfitSegs.length > 0 && profitSplitChartRef.value?.isConnected) {
      if (profitSplitChart) { try { profitSplitChart.destroy() } catch {} }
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
    } else if (profitSplitChart) {
      try { profitSplitChart.destroy() } catch {}
      profitSplitChart = null
    }

    if (proRataTrendChartRef.value?.isConnected) {
      if (proRataTrendChart) { try { proRataTrendChart.destroy() } catch {} }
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
    if (profitSplitChart) { try { profitSplitChart.destroy() } catch {} profitSplitChart = null }
    if (proRataTrendChart) { try { proRataTrendChart.destroy() } catch {} proRataTrendChart = null }
  }
}

watch(
  () => [
    store.activeTab.value,
    store.statsSubTab.value,
    store.isUnlocked.value,
    store.businessStats.value,
    store.resolvedTheme.value
  ],
  () => nextTick(() => renderProfitCharts(true)),
  { flush: 'post' }
)

onMounted(() => nextTick(() => renderProfitCharts(true)))
onBeforeUnmount(destroyCharts)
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
        <div class="stats-invest-grid tabular mb-3">
          <div class="stats-invest-tile">
            <div class="stats-kpi-label">Total buying cost</div>
            <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalBuyingCost) }}</div>
            <div class="small" style="color: var(--ink-muted);">
              {{ store.businessStats.value.buyingSummary.dealsWithBuyingPrice }}/{{ store.businessStats.value.totalCustomers }} deals tracked
            </div>
          </div>

          <div class="stats-invest-tile">
            <div class="stats-kpi-label">Net capital outlaid</div>
            <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.netCapitalOutlaid) }}</div>
            <div class="small" style="color: var(--ink-muted);">Buying cost − Down</div>
          </div>

          <div class="stats-invest-tile" :class="store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0 ? 'is-warn' : 'is-profit'">
            <div class="stats-kpi-label">
              {{ store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0 ? 'Cost still unrecovered' : 'Net true profit' }}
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

          <div class="stats-invest-tile is-profit">
            <div class="stats-kpi-label">True expected profit</div>
            <div class="fs-5 fw-bold" style="color: var(--profit-ink);">
              ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalTrueExpectedProfit) }}
            </div>
            <div class="small" style="color: var(--ink-muted);">
              Margin ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalRetailMargin) }} + EMI ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalEmiChargeOnBuying) }}
            </div>
          </div>
        </div>

        <div class="stats-recovery-wrap tabular">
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
      </template>
    </div>

    <div class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-graph-up-arrow me-2" aria-hidden="true"></i>Investment &amp; Return
        </h2>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">All-time portfolio</span>
          <span v-if="store.businessStats.value.investmentSummary.dealsWithMarketPrice > 0" class="badge badge-subtle border tabular" style="color: var(--accent-text);">
            ROI +{{ store.businessStats.value.investmentSummary.roiPct }}%
          </span>
          <span v-if="store.businessStats.value.investmentSummary.missingMarketPriceCount > 0" class="badge badge-subtle border tabular" style="color: var(--ink-muted);">
            {{ store.businessStats.value.investmentSummary.dealsWithMarketPrice }}/{{ store.businessStats.value.totalCustomers }} deals with market price
          </span>
        </div>
      </div>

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
  </div>
</template>

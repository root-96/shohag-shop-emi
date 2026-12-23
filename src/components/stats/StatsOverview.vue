<script setup>
import { useTemplateRef } from 'vue'
import Chart from '../../utils/chartInit.js'
import { useAppStore } from '../../composables/useAppStore.js'
import { destroyChart, useChartLifecycle } from '../../composables/useChart.js'
import { getChartCommon } from '../../utils/chartHelpers.js'

const store = useAppStore()
const healthChartRef = useTemplateRef('healthChartRef')
let healthChart = null

function destroyHealthChart() {
  healthChart = destroyChart(healthChart)
}

function renderHealthChart(animate = true) {
  const stats = store.businessStats.value
  if (
    !store.isUnlocked.value ||
    store.activeTab.value !== 'stats' ||
    store.statsSubTab.value !== 'overview' ||
    !stats ||
    stats.totalCustomers === 0
  ) {
    destroyHealthChart()
    return
  }
  const activeSegs = (stats.statusSegments || []).filter((seg) => seg.count > 0)
  if (!activeSegs.length || !healthChartRef.value?.isConnected) {
    destroyHealthChart()
    return
  }
  const cfg = getChartCommon(store.resolvedTheme.value === 'dark', animate)
  destroyHealthChart()
  healthChart = new Chart(healthChartRef.value, {
    type: 'doughnut',
    data: {
      labels: activeSegs.map((seg) => seg.label),
      datasets: [
        {
          data: activeSegs.map((seg) => seg.count),
          backgroundColor: activeSegs.map((seg) => seg.color),
          borderWidth: 2,
          borderColor: cfg.palette.surface,
          hoverOffset: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      animation: { duration: cfg.animDuration },
      onClick(_evt, elements) {
        if (elements?.length > 0) {
          const seg = activeSegs[elements[0].index]
          if (seg) store.jumpToStatusFilter(seg.filterKey)
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...cfg.commonTooltip,
          callbacks: {
            label(ctx) {
              const seg = activeSegs[ctx.dataIndex]
              return ` ${seg.label}: ${seg.count} (${seg.pct}%)`
            }
          }
        }
      }
    }
  })
}

useChartLifecycle(
  () => [
    store.activeTab.value,
    store.statsSubTab.value,
    store.isUnlocked.value,
    store.businessStats.value,
    store.resolvedTheme.value
  ],
  renderHealthChart,
  destroyHealthChart
)
</script>

<template>
  <div role="tabpanel" aria-labelledby="stats-subtab-overview">
    <div class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div class="d-flex flex-wrap align-items-center gap-2">
          <h2 class="h6 fw-bold mb-0">
            <i class="bi bi-calendar-range me-2" aria-hidden="true"></i>Date Range &amp; Period Activity
          </h2>
          <span class="badge badge-subtle border tabular">
            {{ store.businessStats.value.dateRange.label }}
            <template
              v-if="
                store.businessStats.value.dateRange.isBounded &&
                store.businessStats.value.dateRange.preset !== 'custom' &&
                store.businessStats.value.dateRange.from &&
                store.businessStats.value.dateRange.to
              "
            >
              · {{ store.formatShortDate(store.businessStats.value.dateRange.from) }} – {{ store.formatShortDate(store.businessStats.value.dateRange.to) }}
            </template>
          </span>
          <span
            v-if="store.businessStats.value.dateRange.isBounded"
            class="badge badge-subtle border"
            style="color: var(--accent-text);"
          >Filtered by date range</span>
        </div>
        <button
          v-if="store.statsRangePreset.value !== 'all'"
          type="button"
          class="btn btn-sm btn-outline-secondary py-0 px-2"
          @click="store.resetStatsDateRange"
        >
          Reset
        </button>
      </div>

      <div class="stats-date-controls mb-3">
        <div class="chip-row flex-grow-1" role="group" aria-label="Select statistics date range">
          <button
            v-for="p in store.statsDatePresets"
            :key="p.id"
            type="button"
            class="chip-btn"
            :class="{ 'is-active': store.statsRangePreset.value === p.id }"
            :aria-pressed="store.statsRangePreset.value === p.id ? 'true' : 'false'"
            @click="store.selectStatsPreset(p.id)"
          >
            {{ p.label }}
          </button>
        </div>
        <div class="stats-date-inputs">
          <div>
            <label for="statsFromDate" class="stats-kpi-label d-block mb-1">From</label>
            <input
              id="statsFromDate"
              v-model="store.statsCustomFrom.value"
              type="date"
              class="form-control form-control-sm tabular"
              @input="store.onStatsCustomDateInput"
            >
          </div>
          <div>
            <label for="statsToDate" class="stats-kpi-label d-block mb-1">To</label>
            <input
              id="statsToDate"
              v-model="store.statsCustomTo.value"
              type="date"
              class="form-control form-control-sm tabular"
              @input="store.onStatsCustomDateInput"
            >
          </div>
        </div>
      </div>

      <div class="stats-period-grid tabular">
        <div class="stats-period-tile">
          <div class="stats-kpi-label">Collected in range</div>
          <div class="fs-5 fw-bold" style="color: var(--profit-ink);">
            ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.collectedAmount) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.periodSummary.collectedCount }}
            {{ store.businessStats.value.periodSummary.collectedCount === 1 ? 'payment' : 'payments' }}
          </div>
          <div v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="small fw-semibold" style="color: var(--accent-text);">
            True profit collected: ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.collectedTrueProfit) }}
          </div>
          <div v-else-if="store.businessStats.value.investmentSummary.dealsWithMarketPrice > 0" class="small fw-semibold" style="color: var(--accent-text);">
            Est. pro-rata profit: ৳ {{ store.formatTaka(store.businessStats.value.profitBreakdown.periodProfitCollected) }}
          </div>
          <div
            v-if="store.businessStats.value.periodSummary.collectedDeltaPct !== null"
            class="small fw-semibold mt-1"
            :style="{ color: store.businessStats.value.periodSummary.collectedDeltaPct >= 0 ? 'var(--profit-ink)' : 'var(--danger-ink)' }"
          >
            {{ store.businessStats.value.periodSummary.collectedDeltaPct >= 0 ? '+' : '' }}{{ store.businessStats.value.periodSummary.collectedDeltaPct }}% vs prev period
          </div>
        </div>

        <div class="stats-period-tile">
          <div class="stats-kpi-label">New EMI sales</div>
          <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.periodSummary.newSalesFinanced) }}</div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.periodSummary.newSalesCount }}
            {{ store.businessStats.value.periodSummary.newSalesCount === 1 ? 'deal' : 'deals' }} ·
            Down ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.newSalesDown) }}
          </div>
          <div v-if="store.businessStats.value.periodSummary.bookedTrackedCount > 0" class="small fw-semibold" style="color: var(--profit-ink);">
            Profit booked: ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedCombinedProfit) }}
            <span class="fw-normal" style="color: var(--ink-muted);">
              (Mkt ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedMarketProfit) }} + EMI ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedEmiProfit) }})
            </span>
          </div>
        </div>

        <div class="stats-period-tile">
          <div class="stats-kpi-label">Scheduled due in range</div>
          <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.periodSummary.scheduledExpected) }}</div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.periodSummary.scheduledPaidPct }}% paid ·
            Unpaid ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.scheduledUnpaid) }} ({{ store.businessStats.value.periodSummary.scheduledCount }} EMIs)
          </div>
        </div>

        <div class="stats-period-tile">
          <div class="stats-kpi-label">Daily collection pace</div>
          <div class="fs-5 fw-bold" style="color: var(--accent-text);">
            ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.avgDailyCollected) }}<span class="small fw-normal">/day</span>
          </div>
          <div class="small" style="color: var(--ink-muted);">
            Over {{ store.businessStats.value.periodSummary.spanDays }} {{ store.businessStats.value.periodSummary.spanDays === 1 ? 'day' : 'days' }}
          </div>
        </div>
      </div>

      <div v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="stats-invest-grid tabular mt-2">
        <div class="stats-period-tile">
          <div class="stats-kpi-label">Purchase cost / investment <span class="fw-normal">(in range)</span></div>
          <div class="fs-5 fw-bold">
            ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedBuyingCost) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            <template v-if="store.businessStats.value.periodSummary.bookedTrackedCount > 0">
              Net outlaid ৳ {{ store.formatTaka(Math.max(0, store.businessStats.value.periodSummary.bookedBuyingCost - store.businessStats.value.periodSummary.bookedDownPayment)) }} (after down) · {{ store.businessStats.value.periodSummary.bookedTrackedCount }}/{{ store.businessStats.value.periodSummary.newSalesCount }} tracked
            </template>
            <template v-else>No buy-tracked sales in range</template>
          </div>
        </div>

        <div class="stats-period-tile">
          <div class="stats-kpi-label">Total sale price (incl. EMI) <span class="fw-normal">(in range)</span></div>
          <div class="fs-5 fw-bold">
            ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedSellValue) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            <template v-if="store.businessStats.value.periodSummary.bookedTrackedCount > 0">
              Down ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedDownPayment) }} + EMI ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.bookedFinanced) }}<template v-if="store.businessStats.value.periodSummary.newSalesCount > store.businessStats.value.periodSummary.bookedTrackedCount"> · All deals ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.newSalesDown + store.businessStats.value.periodSummary.newSalesFinanced) }}</template>
            </template>
            <template v-else-if="store.businessStats.value.periodSummary.newSalesCount > 0">
              All deals ৳ {{ store.formatTaka(store.businessStats.value.periodSummary.newSalesDown + store.businessStats.value.periodSummary.newSalesFinanced) }} (buy price missing)
            </template>
            <template v-else>No sales in range</template>
          </div>
        </div>
      </div>
    </div>

    <div class="stats-hero-grid mb-3">
      <div class="ledger-card p-3">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <h2 class="h6 fw-bold mb-0">
            <i class="bi bi-pie-chart me-2" aria-hidden="true"></i>EMI Portfolio Overview
          </h2>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <span class="badge badge-subtle border" style="color: var(--ink-muted);">All-time portfolio</span>
            <span class="badge badge-subtle border">{{ store.modeLabel.value }}</span>
          </div>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-12 col-sm-4">
            <div class="stats-kpi-label">Total remaining due</div>
            <div class="fs-4 fw-bold tabular">৳ {{ store.formatTaka(store.businessStats.value.totalRemainingDue) }}</div>
          </div>
          <div class="col-6 col-sm-4">
            <div class="stats-kpi-label">Current due (till today)</div>
            <div
              class="fs-5 fw-bold tabular"
              :style="{
                color:
                  store.businessStats.value.totalOverdue > 0
                    ? 'var(--danger-ink)'
                    : store.businessStats.value.totalDueToday > 0
                      ? 'var(--warn-ink)'
                      : 'var(--profit-ink)'
              }"
            >
              ৳ {{ store.formatTaka(store.businessStats.value.totalDueTillToday) }}
            </div>
          </div>
          <div class="col-6 col-sm-4">
            <div class="stats-kpi-label">Collection rate</div>
            <div class="fs-5 fw-bold tabular" style="color: var(--profit-ink);">{{ store.businessStats.value.collectionPct }}%</div>
          </div>
        </div>

        <div
          class="stats-book-bar mb-2"
          role="img"
          :aria-label="'Portfolio book breakdown of ৳ ' + store.formatTaka(store.businessStats.value.totalBookValue)"
        >
          <div
            v-for="seg in store.businessStats.value.portfolioSegments"
            v-show="seg.amount > 0"
            :key="seg.key"
            class="stats-book-seg"
            :style="{ width: seg.widthPct + '%', backgroundColor: seg.color }"
          ></div>
        </div>

        <dl class="stats-book-legend tabular mb-3">
          <div v-for="seg in store.businessStats.value.portfolioSegments" :key="seg.key" class="stats-book-legend-item">
            <dt class="stats-legend-dt">
              <span class="stats-swatch" :style="{ backgroundColor: seg.color }" aria-hidden="true"></span>
              <span>{{ seg.label }}</span>
            </dt>
            <dd class="stats-legend-dd mb-0">৳ {{ store.formatTaka(seg.amount) }} ({{ seg.pct }}%)</dd>
          </div>
        </dl>

        <div class="stats-econ-grid tabular">
          <div class="stats-econ-cell">
            <div class="stats-kpi-label">Total book (w/ down)</div>
            <div class="fw-bold small">৳ {{ store.formatTaka(store.businessStats.value.totalBookValue) }}</div>
          </div>
          <div class="stats-econ-cell">
            <div class="stats-kpi-label">Down payments</div>
            <div class="fw-bold small">৳ {{ store.formatTaka(store.businessStats.value.totalDownPayment) }}</div>
          </div>
          <div class="stats-econ-cell">
            <div class="stats-kpi-label">
              EMI charge<span v-if="store.businessStats.value.avgInterestRate !== null"> (avg {{ store.businessStats.value.avgInterestRate }}%)</span>
            </div>
            <div class="fw-bold small">
              {{ store.businessStats.value.dealsWithMarketPrice > 0 ? '৳ ' + store.formatTaka(store.businessStats.value.totalEmiCharge) : '—' }}
            </div>
          </div>
          <div class="stats-econ-cell">
            <div class="stats-kpi-label">Average deal</div>
            <div class="fw-bold small">৳ {{ store.formatTaka(store.businessStats.value.avgDealSize) }}</div>
          </div>
        </div>
      </div>

      <div class="ledger-card p-3 d-flex flex-column">
        <div class="d-flex align-items-center justify-content-between gap-2 mb-3">
          <h2 class="h6 fw-bold mb-0">
            <i class="bi bi-heart-pulse me-2" aria-hidden="true"></i>Account Health
          </h2>
          <span class="small tabular" style="color: var(--ink-muted);">{{ store.businessStats.value.totalCustomers }} total</span>
        </div>

        <div class="stats-health-body my-auto">
          <div class="stats-health-canvas-wrap">
            <canvas
              ref="healthChartRef"
              role="img"
              :aria-label="store.businessStats.value.activeCount + ' active and ' + store.businessStats.value.paidCount + ' paid off out of ' + store.businessStats.value.totalCustomers + ' customers'"
            ></canvas>
            <div class="stats-donut-center">
              <div class="fs-4 fw-bold lh-1 tabular">{{ store.businessStats.value.activeCount }}</div>
              <div class="small lh-sm" style="color: var(--ink-muted);">active</div>
            </div>
          </div>

          <div class="stats-status-list">
            <button
              v-for="seg in store.businessStats.value.statusSegments"
              :key="seg.key"
              type="button"
              class="stats-status-btn tabular"
              @click="store.jumpToStatusFilter(seg.filterKey)"
            >
              <span class="d-flex align-items-center gap-2 min-w-0">
                <span class="stats-swatch" :style="{ backgroundColor: seg.color }" aria-hidden="true"></span>
                <span class="fw-semibold text-truncate">{{ seg.label }}</span>
              </span>
              <span class="fw-bold ms-2 flex-shrink-0">
                {{ seg.count }} <span class="fw-normal" style="color: var(--ink-muted);">({{ seg.pct }}%)</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <h2 class="h6 fw-bold mb-0">
            <i class="bi bi-bag-check me-2" aria-hidden="true"></i>True Profit Summary (Buy Price)
          </h2>
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">All-time</span>
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">
            <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Internal only
          </span>
          <span class="badge badge-subtle border tabular" style="color: var(--profit-ink);">
            True ROI {{ store.businessStats.value.buyingSummary.trueRoiPct >= 0 ? '+' : '' }}{{ store.businessStats.value.buyingSummary.trueRoiPct }}%
          </span>
        </div>
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary py-0 px-2"
          @click="store.statsSubTab.value = 'profit'"
        >
          Full analysis <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>
        </button>
      </div>

      <div class="stats-invest-grid tabular mb-2">
        <div class="stats-invest-tile">
          <div class="stats-kpi-label">Total purchase cost / investment</div>
          <div class="fs-5 fw-bold">
            ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalBuyingCost) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            Net outlaid ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.netCapitalOutlaid) }} (after down) · {{ store.businessStats.value.buyingSummary.dealsWithBuyingPrice }}/{{ store.businessStats.value.totalCustomers }} tracked
          </div>
        </div>
        <div class="stats-invest-tile">
          <div class="stats-kpi-label">Total sale price (incl. EMI)</div>
          <div class="fs-5 fw-bold">
            ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.buyingTrackedExpectedReturn) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            Down ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.buyingTrackedDownPayment) }} + EMI ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.buyingTrackedFinanced) }}<template v-if="store.businessStats.value.buyingSummary.missingBuyingPriceCount > 0"> · All deals ৳ {{ store.formatTaka(store.businessStats.value.totalBookValue) }}</template>
          </div>
        </div>
      </div>

      <div class="stats-three-grid tabular mb-2">
        <div class="stats-invest-tile is-accent">
          <div class="stats-kpi-label">Profit at market price</div>
          <div class="fs-5 fw-bold" style="color: var(--accent-text);">
            ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalRetailMargin) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.buyingSummary.retailMarginSharePct }}% of total · {{ store.businessStats.value.buyingSummary.retailMarginOnCostPct >= 0 ? '+' : '' }}{{ store.businessStats.value.buyingSummary.retailMarginOnCostPct }}% on buy
          </div>
        </div>
        <div class="stats-invest-tile is-profit">
          <div class="stats-kpi-label">Profit by EMI charge</div>
          <div class="fs-5 fw-bold" style="color: var(--profit-ink);">
            ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalEmiChargeOnBuying) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.buyingSummary.emiChargeSharePct }}% of total · +{{ store.businessStats.value.buyingSummary.emiChargeOnCostPct }}% on buy
          </div>
        </div>
        <div class="stats-invest-tile is-teal">
          <div class="stats-kpi-label">Combined total profit</div>
          <div class="fs-5 fw-bold" style="color: light-dark(#0F766E, #5EEAD4);">
            ৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.totalTrueExpectedProfit) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.buyingSummary.netMarginOnSalePct }}% net margin · +{{ store.businessStats.value.buyingSummary.combinedMarkupOnCostPct }}% on buy
          </div>
        </div>
      </div>

      <div
        v-if="store.businessStats.value.buyingSummary.trueProfitMixSegments.length > 0"
        class="stats-book-bar"
        role="img"
        :aria-label="'Combined profit mix: Market ' + store.businessStats.value.buyingSummary.retailMarginSharePct + '%, EMI ' + store.businessStats.value.buyingSummary.emiChargeSharePct + '%'"
      >
        <div
          v-for="seg in store.businessStats.value.buyingSummary.trueProfitMixSegments"
          :key="seg.key"
          class="stats-book-seg"
          :style="{ width: seg.widthPct + '%', backgroundColor: seg.color }"
        ></div>
      </div>
    </div>

    <div class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-clock-history me-2" aria-hidden="true"></i>Due Date Windows &amp; Milestones
        </h2>
        <span class="small tabular" style="color: var(--ink-muted);">From {{ store.formatShortDate(store.today.value) }}</span>
      </div>

      <div class="stats-windows-grid tabular">
        <div class="stats-window-tile" :class="{ 'is-danger': store.businessStats.value.dateWindows.overdue.amount > 0 }">
          <div class="stats-kpi-label">Overdue</div>
          <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.dateWindows.overdue.amount) }}</div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.dateWindows.overdue.count }} EMIs<template v-if="store.businessStats.value.dateWindows.overdue.oldestDays > 0"> · oldest {{ store.businessStats.value.dateWindows.overdue.oldestDays }}d ({{ store.formatShortDate(store.businessStats.value.dateWindows.overdue.oldestDate) }})</template>
          </div>
        </div>

        <div class="stats-window-tile" :class="{ 'is-warn': store.businessStats.value.dateWindows.dueToday.amount > 0 }">
          <div class="stats-kpi-label">Due today</div>
          <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.dateWindows.dueToday.amount) }}</div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.dateWindows.dueToday.count }}
            {{ store.businessStats.value.dateWindows.dueToday.count === 1 ? 'installment' : 'installments' }}
          </div>
        </div>

        <div class="stats-window-tile">
          <div class="stats-kpi-label">Next 7 days</div>
          <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.dateWindows.next7Days.amount) }}</div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.dateWindows.next7Days.count }}
            {{ store.businessStats.value.dateWindows.next7Days.count === 1 ? 'installment' : 'installments' }}
          </div>
        </div>

        <div class="stats-window-tile">
          <div class="stats-kpi-label">Next 30 days</div>
          <div class="fs-5 fw-bold">৳ {{ store.formatTaka(store.businessStats.value.dateWindows.next30Days.amount) }}</div>
          <div class="small" style="color: var(--ink-muted);">
            {{ store.businessStats.value.dateWindows.next30Days.count }}
            {{ store.businessStats.value.dateWindows.next30Days.count === 1 ? 'installment' : 'installments' }}
          </div>
        </div>
      </div>

      <div class="stats-milestones tabular">
        <div class="stats-milestone-item">
          <span class="stats-kpi-label d-block">Next upcoming due</span>
          <template v-if="store.businessStats.value.dateWindows.nextUpcoming">
            <div class="small fw-semibold">
              {{ store.formatShortDate(store.businessStats.value.dateWindows.nextUpcoming.dueDate) }}
              <span class="fw-normal" style="color: var(--ink-muted);">
                ({{ store.businessStats.value.dateWindows.nextUpcoming.daysUntil === 0 ? 'Today' : 'in ' + store.businessStats.value.dateWindows.nextUpcoming.daysUntil + 'd' }})
              </span>
              · ৳ {{ store.formatTaka(store.businessStats.value.dateWindows.nextUpcoming.amount) }}
              —
              <button
                type="button"
                class="btn btn-link btn-sm p-0 fw-bold text-decoration-none align-baseline"
                style="color: var(--accent-text);"
                @click="store.openDetailDialog(store.businessStats.value.dateWindows.nextUpcoming.customerId)"
              >
                {{ store.businessStats.value.dateWindows.nextUpcoming.customerName }}
              </button>
            </div>
          </template>
          <div v-else class="small" style="color: var(--profit-ink);">All future installments cleared.</div>
        </div>

        <div class="stats-milestone-item">
          <span class="stats-kpi-label d-block">Last payment received</span>
          <template v-if="store.businessStats.value.dateWindows.lastPayment">
            <div class="small fw-semibold">
              {{ store.formatShortDate(store.businessStats.value.dateWindows.lastPayment.paymentDate) }}
              <span class="fw-normal" style="color: var(--ink-muted);">
                ({{ store.businessStats.value.dateWindows.lastPayment.daysAgo === 0 ? 'Today' : store.businessStats.value.dateWindows.lastPayment.daysAgo + 'd ago' }})
              </span>
              · ৳ {{ store.formatTaka(store.businessStats.value.dateWindows.lastPayment.amount) }}
              — {{ store.businessStats.value.dateWindows.lastPayment.customerName }}
            </div>
          </template>
          <div v-else class="small" style="color: var(--ink-muted);">No payments recorded yet.</div>
        </div>
      </div>
    </div>

    <div v-if="store.businessStats.value.buyingSummary.missingBuyingPriceCount > 0" class="missing-cost-banner mt-3" role="status">
      <div class="d-flex align-items-center gap-2 min-w-0">
        <i class="bi bi-exclamation-triangle-fill flex-shrink-0" aria-hidden="true"></i>
        <span class="small">
          <strong>{{ store.businessStats.value.buyingSummary.missingBuyingPriceCount }}/{{ store.businessStats.value.totalCustomers }}</strong>
          past {{ store.businessStats.value.buyingSummary.missingBuyingPriceCount === 1 ? 'deal is' : 'deals are' }} missing <strong>Buying price</strong> (internal). Add it for true profit stats.
        </span>
      </div>
      <button type="button" class="btn btn-sm btn-warning fw-semibold flex-shrink-0" @click="store.openNextMissingBuyingPrice">
        Fill next
      </button>
    </div>
  </div>
</template>

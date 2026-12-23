<script setup>
import { useTemplateRef } from 'vue'
import Chart from '../../utils/chartInit.js'
import { useAppStore } from '../../composables/useAppStore.js'
import { destroyChart, useChartLifecycle } from '../../composables/useChart.js'
import { getChartCommon } from '../../utils/chartHelpers.js'
import { formatCompactTaka, formatTaka } from '../../utils/format.js'

const store = useAppStore()
const agingChartRef = useTemplateRef('agingChartRef')
let agingChart = null

function destroyAgingChart() {
  agingChart = destroyChart(agingChart)
}

function renderAgingChart(animate = true) {
  const stats = store.businessStats.value
  if (
    !store.isUnlocked.value ||
    store.activeTab.value !== 'stats' ||
    store.statsSubTab.value !== 'risk' ||
    !stats ||
    stats.agingTotal <= 0 ||
    !agingChartRef.value?.isConnected
  ) {
    destroyAgingChart()
    return
  }
  const cfg = getChartCommon(store.resolvedTheme.value === 'dark', animate)
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  const buckets = stats.agingBuckets || []
  destroyAgingChart()
  agingChart = new Chart(agingChartRef.value, {
    type: 'bar',
    data: {
      labels: buckets.map((b) => b.label),
      datasets: [
        {
          label: 'Overdue Amount (BDT)',
          data: buckets.map((b) => b.amount),
          backgroundColor: [palette.warnBg, '#EA580C', palette.danger, '#991B1B'],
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
            label(ctx) {
              const b = buckets[ctx.dataIndex]
              const extra = b ? ` (${b.count} EMIs · ${b.pct}%)` : ''
              return ` ৳ ${formatTaka(ctx.parsed.x)}${extra}`
            }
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
}

useChartLifecycle(
  () => [store.activeTab.value, store.statsSubTab.value, store.isUnlocked.value, store.businessStats.value, store.resolvedTheme.value],
  renderAgingChart,
  destroyAgingChart
)
</script>

<template>
  <div role="tabpanel" aria-labelledby="stats-subtab-risk">
    <div v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <h2 class="h6 fw-bold mb-0">
            <i class="bi bi-shield-fill-exclamation me-2" aria-hidden="true"></i>Capital at Risk (Buy Cost Exposed)
          </h2>
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">
            <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Internal only
          </span>
        </div>
        <span
          class="badge badge-subtle border tabular"
          :style="{ color: store.businessStats.value.capitalAtRisk.amount > 0 ? 'var(--danger-ink)' : 'var(--profit-ink)' }"
        >
          {{ store.businessStats.value.capitalAtRisk.pctOfBuyingCost }}% of total buy cost
        </span>
      </div>
      <div class="d-flex flex-wrap align-items-baseline justify-content-between gap-2 tabular">
        <div>
          <div
            class="fs-4 fw-bold"
            :style="{ color: store.businessStats.value.capitalAtRisk.amount > 0 ? 'var(--danger-ink)' : 'var(--profit-ink)' }"
          >
            ৳ {{ store.formatTaka(store.businessStats.value.capitalAtRisk.amount) }}
          </div>
          <div class="small" style="color: var(--ink-muted);">
            <template v-if="store.businessStats.value.capitalAtRisk.count > 0">
              {{ store.businessStats.value.capitalAtRisk.count }} overdue {{ store.businessStats.value.capitalAtRisk.count === 1 ? 'deal' : 'deals' }} still below buy cost ({{ store.businessStats.value.capitalAtRisk.pctOfUnrecovered }}% of unrecovered cost)
            </template>
            <template v-else>
              No overdue deals are still below buy cost.
            </template>
          </div>
        </div>
        <div v-if="store.businessStats.value.buyingSummary.unrecoveredBuyingCost > 0" class="small text-end" style="color: var(--ink-muted);">
          Unrecovered buy cost: <strong class="tabular">৳ {{ store.formatTaka(store.businessStats.value.buyingSummary.unrecoveredBuyingCost) }}</strong>
        </div>
      </div>
    </div>

    <div class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-hourglass-split me-2" aria-hidden="true"></i>Overdue Aging
        </h2>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="badge badge-subtle border" style="color: var(--ink-muted);">All-time overdue</span>
          <span class="badge badge-subtle border tabular" :style="{ color: store.businessStats.value.totalOverdue > 0 ? 'var(--danger-ink)' : 'var(--profit-ink)' }">
            PAR {{ store.businessStats.value.parPct }}%
          </span>
        </div>
      </div>

      <div v-if="store.businessStats.value.agingTotal === 0" class="p-3 text-center small" style="color: var(--profit-ink);">
        <i class="bi bi-check-circle me-1" aria-hidden="true"></i>No overdue installments — portfolio is clean.
      </div>
      <template v-else>
        <div class="stats-aging-grid tabular mb-3">
          <div v-for="b in store.businessStats.value.agingBuckets" :key="b.key" class="stats-invest-tile" :class="{ 'is-warn': b.amount > 0 }">
            <div class="stats-kpi-label">{{ b.label }}</div>
            <div class="fs-6 fw-bold">৳ {{ store.formatTaka(b.amount) }}</div>
            <div class="small" style="color: var(--ink-muted);">{{ b.count }} EMIs ({{ b.pct }}%)</div>
          </div>
        </div>
        <figure class="mb-0">
          <div class="stats-chart-canvas-wrap stats-chart-canvas-aging">
            <canvas ref="agingChartRef" role="img" aria-label="Overdue installment amounts grouped by days overdue"></canvas>
          </div>
        </figure>
      </template>
    </div>

    <div class="ledger-card mb-3">
      <div class="ledger-card-head d-flex align-items-center justify-content-between gap-2">
        <h2 class="h6 mb-0">
          <i class="bi bi-shield-exclamation me-2" aria-hidden="true"></i>Customer Risk Watchlist
        </h2>
        <span class="small tabular" style="color: var(--ink-muted);">{{ store.businessStats.value.riskCustomers.length }} needing attention</span>
      </div>
      <div v-if="store.businessStats.value.riskCustomers.length === 0" class="p-3 text-center small" style="color: var(--profit-ink);">
        No customers are overdue or due today.
      </div>
      <div v-else class="table-responsive">
        <table class="table table-sm table-hover align-middle mb-0 small">
          <caption class="visually-hidden">Customers ranked by overdue days and amount</caption>
          <thead>
            <tr>
              <th scope="col">Customer / Item</th>
              <th scope="col">Due Date</th>
              <th scope="col">Severity</th>
              <th scope="col" class="text-end">Due Now</th>
              <th scope="col" class="text-end">Total Remaining</th>
              <th v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" scope="col" class="text-end">Buy Cost Exposed</th>
              <th scope="col" class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="rc in store.businessStats.value.riskCustomers" :key="rc.customerId">
              <th scope="row" class="fw-semibold">
                <button type="button" class="btn btn-link p-0 text-start fw-bold text-decoration-none" style="color: var(--ink);" @click="store.openDetailDialog(rc.customerId)">
                  {{ rc.customerName }}
                </button>
                <div class="small fw-normal" style="color: var(--ink-muted);">
                  {{ rc.product }}<template v-if="rc.overdueDays > 0"> · {{ rc.overdueDays }}d late ({{ rc.overdueInstallments }} EMI)</template>
                </div>
                <div v-if="rc.saleDate" class="small fw-normal tabular" style="color: var(--ink-muted);">
                  Sale {{ store.formatShortDate(rc.saleDate) }}
                </div>
              </th>
              <td
                class="tabular text-nowrap"
                :style="{ color: rc.oldestOverdueDate ? 'var(--danger-ink)' : 'var(--warn-ink)' }"
              >
                <template v-if="rc.oldestOverdueDate">
                  <div class="small" style="color: var(--ink-muted);">Since</div>
                  {{ store.formatShortDate(rc.oldestOverdueDate) }}
                </template>
                <template v-else-if="rc.nextDueDate">{{ store.formatShortDate(rc.nextDueDate) }}</template>
                <template v-else>—</template>
              </td>
              <td>
                <span class="status-pill" :class="rc.riskLevel === 'high' ? 'status-overdue' : rc.riskLevel === 'medium' ? 'status-soon' : 'status-upcoming'">
                  {{ rc.riskLevel === 'high' ? 'High (' + rc.overdueDays + 'd)' : rc.riskLevel === 'medium' ? 'Medium (' + rc.overdueDays + 'd)' : 'Due today' }}
                </span>
              </td>
              <td class="text-end tabular fw-bold" :style="{ color: rc.overdueAmount > 0 ? 'var(--danger-ink)' : 'var(--warn-ink)' }">
                ৳ {{ store.formatTaka(rc.dueTillToday) }}
              </td>
              <td class="text-end tabular">৳ {{ store.formatTaka(rc.remainingDue) }}</td>
              <td v-if="store.businessStats.value.buyingSummary.dealsWithBuyingPrice > 0" class="text-end tabular">
                <span v-if="rc.unrecoveredBuyCost === null" style="color: var(--ink-muted);">—</span>
                <span v-else-if="rc.unrecoveredBuyCost > 0" class="fw-bold" style="color: var(--danger-ink);">
                  ৳ {{ store.formatTaka(rc.unrecoveredBuyCost) }}
                </span>
                <span v-else class="small fw-semibold" style="color: var(--profit-ink);">Cost recovered</span>
              </td>
              <td class="text-end">
                <div class="d-inline-flex gap-1">
                  <button type="button" class="btn btn-sm btn-collect py-0 px-2" @click="store.openPaymentDialog(rc.customerId)">Collect</button>
                  <a
                    v-if="store.phoneInfo(rc.phone)"
                    :href="store.whatsAppReminderUrl(rc.ledger)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-sm btn-outline-success py-0 px-2"
                    :aria-label="'WhatsApp reminder to ' + rc.customerName"
                    title="WhatsApp reminder"
                  >
                    <i class="bi bi-whatsapp" aria-hidden="true"></i>
                  </a>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="ledger-card">
      <div class="ledger-card-head d-flex align-items-center justify-content-between gap-2">
        <h2 id="stats-top-title" class="h6 mb-0">
          <i class="bi bi-list-ol me-2" aria-hidden="true"></i>Highest Remaining Balances
        </h2>
        <span class="small tabular" style="color: var(--ink-muted);">Top {{ store.businessStats.value.topDebtors.length }} active</span>
      </div>
      <div v-if="store.businessStats.value.topDebtors.length === 0" class="p-4 text-center small" style="color: var(--ink-muted);">
        All customers are fully paid off.
      </div>
      <div v-else class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <caption class="visually-hidden">Customers with the highest remaining EMI balances</caption>
          <thead>
            <tr>
              <th scope="col">Customer</th>
              <th scope="col">Item</th>
              <th scope="col">Next Due Date</th>
              <th scope="col" class="text-end">Current Due</th>
              <th scope="col" class="text-end">Remaining Due</th>
              <th scope="col" style="min-width: 110px;">Progress</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in store.businessStats.value.topDebtors" :key="item.customer.id">
              <th scope="row" class="fw-semibold">
                <button type="button" class="btn btn-link p-0 text-start fw-bold text-decoration-none" style="color: var(--ink);" @click="store.openDetailDialog(item.customer.id)">
                  {{ item.customer.name }}
                </button>
              </th>
              <td>
                <div>{{ item.customer.product }}</div>
                <div v-if="item.customer.saleDate" class="small tabular" style="color: var(--ink-muted);">
                  Sale {{ store.formatShortDate(item.customer.saleDate) }}
                </div>
              </td>
              <td
                class="tabular"
                :style="{ color: item.nextDue?.isOverdue ? 'var(--danger-ink)' : item.nextDue?.isDueToday ? 'var(--warn-ink)' : 'var(--ink-muted)' }"
              >
                <template v-if="item.nextDue">{{ store.formatShortDate(item.nextDue.dueDate) }}</template>
                <template v-else>—</template>
              </td>
              <td
                class="text-end tabular fw-semibold"
                :style="{ color: item.overdueAmount > 0 ? 'var(--danger-ink)' : item.dueTodayAmount > 0 ? 'var(--warn-ink)' : 'var(--ink-muted)' }"
              >
                ৳ {{ store.formatTaka(item.dueTillToday) }}
              </td>
              <td class="text-end tabular fw-bold">৳ {{ store.formatTaka(item.remainingDue) }}</td>
              <td>
                <div class="d-flex align-items-center gap-2 tabular">
                  <div class="progress-track flex-grow-1">
                    <div class="progress-fill" :style="{ width: item.progressPct + '%' }"></div>
                  </div>
                  <span class="small" style="color: var(--ink-muted);">{{ item.progressPct }}%</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

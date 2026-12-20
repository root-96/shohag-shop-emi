<script setup>
import { useAppStore } from '../composables/useAppStore.js'
import StatsOverview from './stats/StatsOverview.vue'
import StatsProfit from './stats/StatsProfit.vue'
import StatsCashflow from './stats/StatsCashflow.vue'
import StatsRisk from './stats/StatsRisk.vue'

const store = useAppStore()
</script>

<template>
  <section role="tabpanel" aria-labelledby="tab-stats" class="stats-root">
    <div v-if="store.businessStats.value.totalCustomers === 0" class="ledger-card p-4 text-center">
      <div class="fw-bold mb-1">No business stats in {{ store.modeLabel.value }} yet</div>
      <p class="small mb-3" style="color: var(--ink-muted);">
        Add your first installment customer<template v-if="store.isLocalDev"> or switch to Test Data</template> to preview charts, cashflow forecasts, and portfolio breakdowns.
      </p>
      <div class="d-flex justify-content-center gap-2 flex-wrap">
        <button type="button" class="btn btn-sm btn-accent" @click="store.openNewCustomerDialog">
          <i class="bi bi-person-plus me-1" aria-hidden="true"></i>Add first customer
        </button>
        <button v-if="store.isLocalDev && store.appMode.value === 'live'" type="button" class="btn btn-sm btn-outline-secondary" @click="store.useDemoMode">
          Open Test Data
        </button>
      </div>
    </div>

    <template v-else>
      <div class="stats-subtab-header mb-3">
        <div class="stats-subtab-bar" role="tablist" aria-label="Statistics sections">
          <button
            v-for="st in store.statsSubTabs"
            :id="'stats-subtab-' + st.id"
            :key="st.id"
            type="button"
            role="tab"
            class="stats-subtab-btn"
            :class="{ 'is-active': store.statsSubTab.value === st.id }"
            :aria-selected="store.statsSubTab.value === st.id ? 'true' : 'false'"
            @click="store.statsSubTab.value = st.id"
          >
            <i :class="st.icon" aria-hidden="true"></i>
            <span>{{ st.label }}</span>
            <span v-if="st.id === 'risk' && store.businessStats.value.overdueCount > 0" class="stats-subtab-badge tabular">
              {{ store.businessStats.value.overdueCount }}
            </span>
          </button>
        </div>
        <div class="d-flex align-items-center gap-2 ms-auto">
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="store.copyStatsSnapshot">
            <i class="bi bi-clipboard me-1" aria-hidden="true"></i>Copy Summary
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="store.exportStatsCsv">
            <i class="bi bi-filetype-csv me-1" aria-hidden="true"></i>Export CSV
          </button>
        </div>
      </div>

      <StatsOverview v-show="store.statsSubTab.value === 'overview'" />
      <StatsProfit v-show="store.statsSubTab.value === 'profit'" />
      <StatsCashflow v-show="store.statsSubTab.value === 'cashflow'" />
      <StatsRisk v-show="store.statsSubTab.value === 'risk'" />
    </template>
  </section>
</template>

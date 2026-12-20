<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <section class="reconcile-bar py-2" aria-label="Due summary">
    <div class="container-lg">
      <div class="row g-2 align-items-center text-center text-md-start">
        <div class="col-6 col-md-3">
          <div class="reconcile-label">Total Customer Due</div>
          <div class="reconcile-value tabular">৳ {{ store.formatTaka(store.metrics.value.totalRemainingDue) }}</div>
          <div class="reconcile-sub tabular">{{ store.metrics.value.activeCount }} active · {{ store.metrics.value.paidCount }} paid</div>
        </div>
        <div class="col-6 col-md-3">
          <div class="reconcile-label">Collected Today</div>
          <div class="reconcile-value tabular">৳ {{ store.formatTaka(store.metrics.value.collectedToday) }}</div>
          <div class="reconcile-sub tabular">Month: ৳ {{ store.formatTaka(store.metrics.value.collectedThisMonth) }}</div>
        </div>
        <div class="col-6 col-md-3">
          <div class="reconcile-label">Total Collected</div>
          <div class="reconcile-value tabular">৳ {{ store.formatTaka(store.metrics.value.totalCollected) }}</div>
          <div class="reconcile-sub tabular">{{ store.collectionPct.value }}% of ৳ {{ store.formatTaka(store.metrics.value.totalFinanced) }}</div>
        </div>
        <div class="col-6 col-md-3">
          <div class="reconcile-label mb-1">Overdue Status</div>
          <button
            type="button"
            class="overdue-summary-btn tabular"
            :class="store.metrics.value.overdueCount > 0 ? 'overdue-pill-alert' : 'overdue-pill-clear'"
            @click="store.jumpToOverdue"
          >
            <template v-if="store.metrics.value.overdueCount > 0">
              {{ store.metrics.value.overdueCount }} Overdue · ৳ {{ store.formatTaka(store.metrics.value.overdueTotal) }}
            </template>
            <template v-else>
              0 Overdue
            </template>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

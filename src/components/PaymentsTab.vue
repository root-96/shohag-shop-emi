<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <section role="tabpanel" aria-labelledby="tab-payments">
    <div class="row g-2 mb-3">
      <div class="col-6 col-md-3">
        <div class="ledger-card p-3 h-100">
          <div class="small" style="color: var(--ink-muted);">Collected Today</div>
          <div class="fs-5 fw-bold num mt-1">৳ {{ store.formatTaka(store.metrics.value.collectedToday) }}</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="ledger-card p-3 h-100">
          <div class="small" style="color: var(--ink-muted);">This Month</div>
          <div class="fs-5 fw-bold num mt-1">৳ {{ store.formatTaka(store.metrics.value.collectedThisMonth) }}</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="ledger-card p-3 h-100">
          <div class="small" style="color: var(--ink-muted);">Total Collected</div>
          <div class="fs-5 fw-bold num mt-1">৳ {{ store.formatTaka(store.metrics.value.totalCollected) }}</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="ledger-card p-3 h-100">
          <div class="small" style="color: var(--ink-muted);">Payments Logged</div>
          <div class="fs-5 fw-bold num mt-1">{{ store.activePayments.value.length }}</div>
        </div>
      </div>
    </div>

    <div class="ledger-card">
      <div class="ledger-card-head d-flex flex-column gap-2">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <h2 id="payments-table-title" class="h6 mb-0">
            <i class="bi bi-cash-stack me-2" aria-hidden="true"></i>Payment History ({{ store.enrichedPayments.value.length }})
          </h2>
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary d-md-none"
            :aria-pressed="store.mobileTableView.value === 'table'"
            :aria-label="store.mobileTableView.value === 'cards' ? 'Switch to table view' : 'Switch to card view'"
            @click="store.toggleMobileTableView"
          >
            <i class="bi me-1" :class="store.mobileTableView.value === 'cards' ? 'bi-table' : 'bi-card-list'" aria-hidden="true"></i>
            {{ store.mobileTableView.value === 'cards' ? 'Table' : 'Cards' }}
          </button>
        </div>
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-6">
            <search aria-label="Search payments">
              <input
                v-model="store.paymentSearchQuery.value"
                type="search"
                class="form-control form-control-sm"
                placeholder="Filter by customer, item, note..."
                aria-label="Search payments"
                spellcheck="false"
              >
            </search>
          </div>
        </div>
      </div>

      <div
        class="table-wrap"
        :class="{ 'mobile-cards': store.mobileTableView.value === 'cards' }"
        tabindex="0"
        role="region"
        aria-labelledby="payments-table-title"
      >
        <table class="table table-hover align-middle mb-0 small">
          <caption class="visually-hidden">Recorded manual installment payments</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Customer</th>
              <th scope="col">Item</th>
              <th scope="col">Note</th>
              <th scope="col" class="text-end">Amount</th>
              <th scope="col" class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in store.enrichedPayments.value" :key="p.id">
              <th scope="row" class="num fw-semibold">{{ store.formatShortDate(p.paymentDate) }}</th>
              <td data-label="Customer" class="fw-semibold">{{ p.customerName }}</td>
              <td data-label="Item">{{ p.product || '—' }}</td>
              <td data-label="Note" style="color: var(--ink-muted);">{{ p.note || '—' }}</td>
              <td data-label="Amount" class="text-end num fw-bold" style="color: var(--profit-ink);">৳ {{ store.formatTaka(p.amount) }}</td>
              <td data-label="Actions" class="text-end">
                <div class="d-inline-flex gap-1">
                  <button type="button" class="btn btn-sm btn-outline-secondary" aria-label="Edit payment" title="Edit payment" @click="store.openEditPaymentDialog(p, false)">
                    <i class="bi bi-pencil"></i>
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-secondary" aria-label="Open receipt" title="Open receipt" @click="store.openReceiptDialog(p.customerId, p, 'payment')">
                    <i class="bi bi-receipt"></i>
                  </button>
                  <button
                    v-if="store.confirmDeletePaymentId.value !== p.id"
                    type="button"
                    class="btn btn-sm btn-outline-danger"
                    aria-label="Delete payment"
                    @click="store.confirmDeletePaymentId.value = p.id"
                  >
                    <i class="bi bi-trash"></i>
                  </button>
                  <template v-else>
                    <button type="button" class="btn btn-sm btn-danger" :disabled="store.saving.value" @click="store.deletePayment(p.id)">Del</button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="store.saving.value" @click="store.confirmDeletePaymentId.value = null">No</button>
                  </template>
                </div>
              </td>
            </tr>
            <tr v-if="store.enrichedPayments.value.length === 0" class="empty-row">
              <td colspan="6" class="text-center py-4" style="color: var(--ink-muted);">No payments recorded yet.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

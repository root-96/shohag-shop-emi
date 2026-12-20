<script setup>
import { useAppStore } from '../../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <dialog
    id="detailDialog"
    :ref="(el) => (store.dialogRefs.detail = el)"
    class="native-dialog"
    closedby="any"
    aria-labelledby="detailDialogTitle"
  >
    <div class="dialog-header p-3 border-bottom d-flex align-items-center justify-content-between gap-2">
      <div class="min-w-0">
        <h2 id="detailDialogTitle" class="h5 mb-0 fw-bold text-truncate">
          {{ store.detailLedger.value ? store.detailLedger.value.customer.name : 'Customer' }}
        </h2>
        <div v-if="store.detailLedger.value" class="small text-truncate" style="color: var(--ink-muted);">
          {{ store.detailLedger.value.customer.product }}
        </div>
      </div>
      <button type="button" class="btn-close" aria-label="Close" @click="store.closeDialog('detail')"></button>
    </div>

    <div v-if="store.detailLedger.value" class="dialog-body">
      <div class="p-3 rounded-3 mb-3" style="background-color: var(--surface-subtle); border: 1px solid var(--line);">
        <div class="d-flex justify-content-between align-items-baseline">
          <span class="small" style="color: var(--ink-muted);">Remaining due</span>
          <span class="status-pill" :class="store.statusBadgeClass(store.detailLedger.value)">{{ store.statusBadgeText(store.detailLedger.value) }}</span>
        </div>
        <div class="fs-3 fw-bold tabular mt-1">৳ {{ store.formatTaka(store.detailLedger.value.remainingDue) }}</div>
        <div
          class="detail-current-due tabular"
          :class="store.detailLedger.value.overdueAmount > 0 ? 'is-overdue' : store.detailLedger.value.dueTodayAmount > 0 ? 'is-today' : 'is-clear'"
        >
          <span class="fw-semibold">
            Current total due <span class="fw-normal opacity-75">(till today)</span>
          </span>
          <span class="fw-bold detail-current-due-val">৳ {{ store.formatTaka(store.detailLedger.value.dueTillToday) }}</span>
        </div>
        <div class="small tabular mb-2" style="color: var(--ink-muted);">
          Paid ৳ {{ store.formatTaka(store.detailLedger.value.totalPaid) }} of ৳ {{ store.formatTaka(store.detailLedger.value.customer.totalDue) }} ({{ store.detailLedger.value.progressPct }}%)
        </div>
        <div class="progress-track">
          <div class="progress-fill" :style="{ width: store.detailLedger.value.progressPct + '%' }"></div>
        </div>

        <div class="d-flex flex-wrap gap-2 mt-3">
          <button v-if="store.detailLedger.value.remainingDue > 0" type="button" class="btn btn-sm btn-accent" @click="store.openPaymentFromDetail(store.detailLedger.value.customer.id)">
            <i class="bi bi-cash-coin me-1"></i>Collect
          </button>
          <a v-if="store.phoneInfo(store.detailLedger.value.customer.phone)" :href="'tel:' + store.phoneInfo(store.detailLedger.value.customer.phone).tel" class="btn btn-sm btn-outline-secondary">
            <i class="bi bi-telephone me-1"></i>Call
          </a>
          <a v-if="store.phoneInfo(store.detailLedger.value.customer.phone)" :href="store.whatsAppReminderUrl(store.detailLedger.value)" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-success">
            <i class="bi bi-whatsapp me-1"></i>WhatsApp
          </a>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="store.openReceiptDialog(store.detailLedger.value.customer.id, null, 'ledger')">
            <i class="bi bi-receipt me-1"></i>Statement
          </button>
          <button type="button" class="btn btn-sm btn-outline-primary" @click="store.openReceiptDialog(store.detailLedger.value.customer.id, null, 'passbook')">
            <i class="bi bi-book me-1"></i>Passbook
          </button>
        </div>
      </div>

      <div v-if="store.detailDealInfo.value" class="deal-breakdown">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="small fw-bold">EMI deal details</span>
          <span v-if="store.detailDealInfo.value.hasCustomSchedule" class="badge badge-subtle border">Custom schedule</span>
        </div>
        <div class="deal-grid tabular">
          <div>
            <div class="deal-cell-label">Market price</div>
            <div class="deal-cell-val">{{ store.detailDealInfo.value.marketPrice > 0 ? '৳ ' + store.formatTaka(store.detailDealInfo.value.marketPrice) : '—' }}</div>
          </div>
          <div>
            <div class="deal-cell-label">Down payment</div>
            <div class="deal-cell-val">
              <template v-if="store.detailDealInfo.value.downPayment > 0">
                ৳ {{ store.formatTaka(store.detailDealInfo.value.downPayment) }}
                <span v-if="store.detailDealInfo.value.downPct > 0" class="fw-normal" style="color: var(--ink-muted);">({{ store.detailDealInfo.value.downPct }}%)</span>
              </template>
              <template v-else>—</template>
            </div>
          </div>
          <template v-if="store.detailDealInfo.value.marketPrice > 0">
            <div>
              <div class="deal-cell-label">Principal after down</div>
              <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailDealInfo.value.principal) }}</div>
            </div>
            <div>
              <div class="deal-cell-label">
                Charge<span v-if="store.detailDealInfo.value.hasRate"> ({{ store.detailDealInfo.value.interestRate }}%)</span>
              </div>
              <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailDealInfo.value.charge) }}</div>
            </div>
            <div>
              <div class="deal-cell-label">Total price (w/ down)</div>
              <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailDealInfo.value.totalPrice) }}</div>
            </div>
          </template>
          <div v-else>
            <div class="deal-cell-label">Interest rate</div>
            <div class="deal-cell-val">{{ store.detailDealInfo.value.hasRate ? store.detailDealInfo.value.interestRate + '%' : '—' }}</div>
          </div>
          <div>
            <div class="deal-cell-label">Installment total</div>
            <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailLedger.value.customer.totalDue) }}</div>
          </div>
          <div>
            <div class="deal-cell-label">Plan</div>
            <div class="deal-cell-val">{{ store.detailLedger.value.customer.months }}m (Last {{ store.detailLedger.value.customer.lmonthPct }}%)</div>
          </div>
          <div>
            <div class="deal-cell-label">Typical EMI</div>
            <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailLedger.value.customer.typicalEmi) }}</div>
          </div>
          <div>
            <div class="deal-cell-label">Last month EMI</div>
            <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailLedger.value.customer.lastEmi) }}</div>
          </div>
          <template v-if="store.detailDealInfo.value.hasBuyingPrice">
            <div>
              <div class="deal-cell-label"><i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Buying price (internal)</div>
              <div class="deal-cell-val">৳ {{ store.formatTaka(store.detailDealInfo.value.buyingPrice) }}</div>
            </div>
            <div>
              <div class="deal-cell-label">True total profit</div>
              <div class="deal-cell-val" :style="{ color: store.detailDealInfo.value.trueTotalProfit >= 0 ? 'var(--profit-ink)' : 'var(--danger-ink)' }">
                ৳ {{ store.formatTaka(store.detailDealInfo.value.trueTotalProfit) }}
                <span v-if="store.detailDealInfo.value.retailMargin !== null" class="fw-normal small" style="color: var(--ink-muted);">
                  (Margin ৳ {{ store.formatTaka(store.detailDealInfo.value.retailMargin) }})
                </span>
              </div>
            </div>
          </template>
        </div>
        <div v-if="!store.detailDealInfo.value.hasBuyingPrice" class="missing-cost-banner mt-2 mb-0 py-2 px-2">
          <span class="small">
            <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true"></i>Buying price missing (internal profit stats)
          </span>
          <button type="button" class="btn btn-sm btn-warning fw-semibold py-0 px-2" @click="store.openEditCustomerDialog(store.detailLedger.value.customer, true)">
            Add buying price
          </button>
        </div>
      </div>

      <div class="small mb-3" style="color: var(--ink-muted);">
        <div v-if="store.detailLedger.value.customer.phone">
          <strong>Phone:</strong> <span class="tabular">{{ store.phoneInfo(store.detailLedger.value.customer.phone)?.display || store.detailLedger.value.customer.phone }}</span>
        </div>
        <div v-if="store.detailLedger.value.customer.address"><strong>Address:</strong> {{ store.detailLedger.value.customer.address }}</div>
        <div v-if="store.detailLedger.value.customer.notes"><strong>Notes:</strong> {{ store.detailLedger.value.customer.notes }}</div>
        <div>
          <strong>Sale:</strong> <span class="tabular">{{ store.formatShortDate(store.detailLedger.value.customer.saleDate) }}</span>
          · <strong>First due:</strong> <span class="tabular">{{ store.formatShortDate(store.detailLedger.value.customer.firstDueDate) }}</span>
        </div>
      </div>

      <div class="d-flex gap-2 mb-3">
        <button type="button" class="btn btn-sm btn-outline-secondary" @click="store.openEditCustomerDialog(store.detailLedger.value.customer)">
          <i class="bi bi-pencil me-1"></i>Edit details
        </button>
        <button
          v-if="!store.confirmDeleteCustomerId.value"
          type="button"
          class="btn btn-sm btn-outline-danger ms-auto"
          @click="store.confirmDeleteCustomerId.value = store.detailLedger.value.customer.id"
        >
          <i class="bi bi-trash me-1"></i>Delete
        </button>
        <div v-else class="d-flex align-items-center gap-2 ms-auto">
          <span class="small fw-semibold" style="color: var(--danger-ink);">Delete all records?</span>
          <button type="button" class="btn btn-sm btn-danger" :disabled="store.saving.value" @click="store.deleteCustomer(store.detailLedger.value.customer.id)">Confirm</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="store.saving.value" @click="store.confirmDeleteCustomerId.value = null">Keep</button>
        </div>
      </div>

      <div class="detail-tab-bar" role="tablist">
        <button
          type="button"
          role="tab"
          class="detail-tab-btn"
          :class="{ 'is-active': store.detailTab.value === 'schedule' }"
          :aria-selected="store.detailTab.value === 'schedule'"
          @click="store.detailTab.value = 'schedule'"
        >
          Schedule ({{ store.detailLedger.value.schedule.length }})
        </button>
        <button
          type="button"
          role="tab"
          class="detail-tab-btn"
          :class="{ 'is-active': store.detailTab.value === 'payments' }"
          :aria-selected="store.detailTab.value === 'payments'"
          @click="store.detailTab.value = 'payments'"
        >
          Payments ({{ store.detailLedger.value.payments.length }})
        </button>
      </div>

      <div v-if="store.detailTab.value === 'schedule'">
        <div v-for="row in store.detailLedger.value.schedule" :key="row.index" class="ledger-row px-0">
          <div>
            <div class="fw-semibold small">
              Month {{ row.index }}
              <span v-if="row.isLast && store.detailLedger.value.schedule.length > 1" style="color: var(--ink-muted); font-weight: 500;">(Last)</span>
            </div>
            <div class="small tabular" style="color: var(--ink-muted);">{{ store.formatShortDate(row.dueDate) }}</div>
          </div>
          <div class="text-end">
            <div class="fw-bold small tabular">৳ {{ store.formatTaka(row.expected) }}</div>
            <div v-if="row.state === 'paid'" class="small fw-semibold" style="color: var(--profit-ink);">Paid</div>
            <div v-else-if="row.state === 'partial'" class="small tabular fw-semibold" style="color: var(--warn-ink);">
              Paid ৳ {{ store.formatTaka(row.paid) }} · Due ৳ {{ store.formatTaka(row.due) }}
            </div>
            <div v-else-if="row.isOverdue" class="small fw-semibold" style="color: var(--danger-ink);">
              Overdue {{ Math.abs(row.daysDiff) }}d
            </div>
            <div v-else-if="row.isDueToday" class="small fw-semibold" style="color: var(--warn-ink);">Due today</div>
            <div v-else class="small" style="color: var(--ink-muted);">Upcoming</div>
          </div>
        </div>
      </div>

      <div v-else>
        <div v-if="store.detailLedger.value.paymentsDesc.length === 0" class="text-center py-4 small" style="color: var(--ink-muted);">
          No payments recorded yet.
        </div>
        <div v-for="p in store.detailLedger.value.paymentsDesc" :key="p.id" class="ledger-row px-0">
          <div class="min-w-0">
            <div class="fw-bold small tabular">৳ {{ store.formatTaka(p.amount) }}</div>
            <div class="small tabular" style="color: var(--ink-muted);">
              {{ store.formatShortDate(p.paymentDate) }}<span v-if="p.note"> · {{ p.note }}</span>
            </div>
          </div>
          <div class="d-flex align-items-center gap-1 flex-shrink-0">
            <button type="button" class="btn btn-sm btn-outline-secondary" aria-label="Edit payment" title="Edit payment" @click="store.openEditPaymentDialog(p, true)">
              <i class="bi bi-pencil"></i>
            </button>
            <button type="button" class="btn btn-sm btn-outline-secondary" aria-label="Open payment receipt" title="Open receipt" @click="store.openReceiptDialog(store.detailLedger.value.customer.id, p, 'payment')">
              <i class="bi bi-receipt"></i>
            </button>
            <button v-if="store.confirmDeletePaymentId.value !== p.id" type="button" class="btn btn-sm btn-outline-danger" aria-label="Delete payment" @click="store.confirmDeletePaymentId.value = p.id">
              <i class="bi bi-trash"></i>
            </button>
            <template v-else>
              <button type="button" class="btn btn-sm btn-danger" :disabled="store.saving.value" @click="store.deletePayment(p.id)">Del</button>
              <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="store.saving.value" @click="store.confirmDeletePaymentId.value = null">No</button>
            </template>
          </div>
        </div>
      </div>
    </div>
  </dialog>
</template>

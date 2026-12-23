<script setup>
import { useAppStore } from '../../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <dialog
    id="paymentDialog"
    :ref="(el) => (store.dialogRefs.payment = el)"
    class="native-dialog"
    closedby="closerequest"
    aria-labelledby="paymentDialogTitle"
  >
    <div class="dialog-header p-3 border-bottom d-flex align-items-center justify-content-between gap-2">
      <h2 id="paymentDialogTitle" class="h5 mb-0 fw-bold">{{ store.paymentForm.id ? 'Edit payment' : 'Collect installment' }}</h2>
      <button type="button" class="btn-close" aria-label="Close" @click="store.closeDialog('payment')"></button>
    </div>

    <form v-if="store.paymentTargetLedger.value" class="dialog-form" novalidate @submit.prevent="store.savePayment">
      <div class="dialog-body">
        <div class="p-3 rounded-3 mb-3" style="background-color: var(--surface-subtle); border: 1px solid var(--line);">
          <div class="fw-bold">{{ store.paymentTargetLedger.value.customer.name }}</div>
          <div class="small" style="color: var(--ink-muted);">{{ store.paymentTargetLedger.value.customer.product }}</div>
          <div class="d-flex justify-content-between align-items-baseline mt-2 pt-2 border-top">
            <span class="small">Remaining due</span>
            <strong class="fs-5 tabular">৳ {{ store.formatTaka(store.paymentTargetLedger.value.remainingDue) }}</strong>
          </div>
          <div v-if="store.paymentTargetLedger.value.overdueAmount > 0" class="d-flex justify-content-between align-items-baseline small mt-1" style="color: var(--danger-ink);">
            <span>Overdue ({{ store.paymentTargetLedger.value.overdueDays }}d)</span>
            <strong class="tabular">৳ {{ store.formatTaka(store.paymentTargetLedger.value.overdueAmount) }}</strong>
          </div>
        </div>

        <div class="mb-3">
          <label for="payAmount" class="form-label fw-semibold small mb-1">
            Amount collected (৳) <span aria-hidden="true" style="color: var(--danger-ink);">*</span>
          </label>
          <input
            id="payAmount"
            :ref="(el) => (store.inputRefs.payAmount = el)"
            v-model="store.paymentForm.amount"
            type="text"
            inputmode="decimal"
            class="form-control form-control-lg fw-bold tabular"
            :class="{ 'input-dirty': store.isPaymentFieldDirty('amount'), 'input-zero': store.isZeroValue(store.paymentForm.amount) }"
            required
            :aria-invalid="store.paymentError.value ? 'true' : null"
            :aria-describedby="store.paymentError.value ? 'payAmountErr' : null"
            @input="store.paymentError.value = ''"
          >
          <div v-if="store.paymentError.value" id="payAmountErr" class="field-error">{{ store.paymentError.value }}</div>

          <div class="chip-row mt-2">
            <button
              v-if="store.paymentTargetLedger.value.dueTillToday > 0"
              type="button"
              class="chip-btn tabular"
              @click="store.paymentForm.amount = String(store.paymentTargetLedger.value.dueTillToday)"
            >
              Due now: ৳ {{ store.formatTaka(store.paymentTargetLedger.value.dueTillToday) }}
            </button>
            <button
              v-if="store.paymentTargetLedger.value.nextDue"
              type="button"
              class="chip-btn tabular"
              @click="store.paymentForm.amount = String(store.paymentTargetLedger.value.nextDue.due)"
            >
              Next EMI: ৳ {{ store.formatTaka(store.paymentTargetLedger.value.nextDue.due) }}
            </button>
            <button
              type="button"
              class="chip-btn tabular"
              @click="store.paymentForm.amount = String(store.paymentTargetLedger.value.remainingDue + (store.paymentForm.id ? store.paymentForm.originalAmount : 0))"
            >
              Full: ৳ {{ store.formatTaka(store.paymentTargetLedger.value.remainingDue + (store.paymentForm.id ? store.paymentForm.originalAmount : 0)) }}
            </button>
          </div>
        </div>

        <div class="mb-3">
          <label for="payDate" class="form-label fw-semibold small mb-1">Payment date</label>
          <input id="payDate" v-model="store.paymentForm.paymentDate" type="date" class="form-control tabular" :class="{ 'input-dirty': store.isPaymentFieldDirty('paymentDate') }" required>
        </div>

        <div class="mb-3">
          <label for="payNote" class="form-label fw-semibold small mb-1">Note (optional)</label>
          <input id="payNote" v-model="store.paymentForm.note" type="text" class="form-control" :class="{ 'input-dirty': store.isPaymentFieldDirty('note') }" placeholder="e.g. Partial payment">
        </div>

        <div class="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center small mb-2" style="background-color: var(--accent-soft);">
          <span>New remaining due</span>
          <strong class="tabular">
            {{ store.previewRemainingAfterPayment.value === 0 ? 'Paid off!' : '৳ ' + store.formatTaka(store.previewRemainingAfterPayment.value) }}
          </strong>
        </div>

        <div class="form-check">
          <input id="openReceiptAfterSave" v-model="store.paymentForm.openReceipt" class="form-check-input" type="checkbox">
          <label for="openReceiptAfterSave" class="form-check-label small">Open shareable receipt after saving</label>
        </div>
      </div>

      <div class="dialog-footer">
        <button type="button" class="btn btn-outline-secondary" :disabled="store.saving.value" @click="store.closeDialog('payment')">Cancel</button>
        <button type="submit" class="btn btn-accent px-4" :disabled="store.saving.value">
          {{ store.saving.value ? 'Saving...' : store.paymentForm.id ? 'Save changes' : 'Save payment' }}
        </button>
      </div>
    </form>
  </dialog>
</template>

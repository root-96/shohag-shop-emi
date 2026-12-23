<script setup>
import { useAppStore } from '../../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <dialog
    id="customerDialog"
    :ref="(el) => (store.dialogRefs.customer = el)"
    class="native-dialog"
    closedby="closerequest"
    aria-labelledby="customerDialogTitle"
  >
    <div class="dialog-header p-3 border-bottom d-flex align-items-center justify-content-between gap-2">
      <h2 id="customerDialogTitle" class="h5 mb-0 fw-bold">
        {{ store.customerForm.id ? 'Edit customer' : store.isLocalDev ? 'Add customer (' + store.modeLabel.value + ')' : 'Add customer' }}
      </h2>
      <button type="button" class="btn-close" aria-label="Close" @click="store.closeDialog('customer')"></button>
    </div>

    <form class="dialog-form" novalidate @submit.prevent="store.saveCustomer">
      <div class="dialog-body">
        <div class="import-strip">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span class="small fw-semibold" style="color: var(--accent-text);">
              <i class="bi bi-calculator me-1" aria-hidden="true"></i>From EMI Calculator
            </span>
            <div class="d-flex flex-wrap gap-1">
              <button v-if="store.isLocalDev && store.appMode.value === 'demo'" type="button" class="btn btn-sm btn-outline-primary py-1 px-2" @click="store.testImportCode">
                <i class="bi bi-magic me-1" aria-hidden="true"></i>Test import code
              </button>
              <button type="button" class="btn btn-sm btn-accent py-1 px-2" @click="store.grabClipboardCode">
                <i class="bi bi-clipboard-check me-1" aria-hidden="true"></i>Grab copied code
              </button>
              <button type="button" class="btn btn-sm btn-outline-secondary py-1 px-2" @click="store.customerForm.importBoxOpen = !store.customerForm.importBoxOpen">
                <i class="bi bi-code-square me-1" aria-hidden="true"></i>Paste
              </button>
            </div>
          </div>
          <div v-if="store.customerForm.importBoxOpen" class="mt-2">
            <div class="input-group input-group-sm">
              <input
                v-model.trim="store.customerForm.importCodeText"
                type="text"
                class="form-control"
                :class="{ 'input-dirty': Boolean(store.customerForm.importCodeText) }"
                placeholder="Paste EMI1:... code here"
                aria-label="Paste EMI code"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              >
              <button type="button" class="btn btn-accent" @click="store.applyManualImportCode">Apply</button>
            </div>
          </div>
          <div v-if="store.customerForm.importSuccess" class="import-success-msg" role="status">
            <i class="bi bi-check-circle-fill me-1" aria-hidden="true"></i>{{ store.customerForm.importSuccess }}
          </div>
          <div v-if="store.customerForm.importError" class="field-error mt-1">{{ store.customerForm.importError }}</div>
        </div>

        <div class="mb-3">
          <label for="custName" class="form-label fw-semibold small mb-1">
            Customer name <span aria-hidden="true" style="color: var(--danger-ink);">*</span>
          </label>
          <input
            id="custName"
            :ref="(el) => (store.inputRefs.custName = el)"
            v-model="store.customerForm.name"
            type="text"
            class="form-control"
            :class="{ 'input-dirty': store.isCustomerFieldDirty('name') }"
            autocomplete="name"
            required
            :aria-invalid="store.customerErrors.name ? 'true' : null"
            :aria-describedby="store.customerErrors.name ? 'custNameErr' : null"
            @blur="store.validateCustomerField('name')"
            @input="store.clearCustomerError('name')"
          >
          <div v-if="store.customerErrors.name" id="custNameErr" class="field-error">{{ store.customerErrors.name }}</div>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-12 col-sm-6">
            <label for="custPhone" class="form-label fw-semibold small mb-1">Phone / WhatsApp</label>
            <input id="custPhone" v-model="store.customerForm.phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="017XXXXXXXX" class="form-control tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('phone') }">
          </div>
          <div class="col-12 col-sm-6">
            <label for="custProduct" class="form-label fw-semibold small mb-1">
              Product / item <span aria-hidden="true" style="color: var(--danger-ink);">*</span>
            </label>
            <input
              id="custProduct"
              :ref="(el) => (store.inputRefs.custProduct = el)"
              v-model="store.customerForm.product"
              type="text"
              placeholder="e.g. Walton Fridge 215L"
              class="form-control"
              :class="{ 'input-dirty': store.isCustomerFieldDirty('product') }"
              required
              :aria-invalid="store.customerErrors.product ? 'true' : null"
              :aria-describedby="store.customerErrors.product ? 'custProductErr' : null"
              @blur="store.validateCustomerField('product')"
              @input="store.clearCustomerError('product')"
            >
            <div v-if="store.customerErrors.product" id="custProductErr" class="field-error">{{ store.customerErrors.product }}</div>
          </div>
        </div>

        <div class="form-section-internal mb-3">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
            <label for="custBuyingPrice" class="form-label fw-semibold small mb-0">
              Buying price (৳)
            </label>
            <span class="badge badge-subtle border small" style="color: var(--ink-muted);">
              <i class="bi bi-eye-slash me-1" aria-hidden="true"></i>Internal only
            </span>
          </div>
          <input
            id="custBuyingPrice"
            :ref="(el) => (store.inputRefs.custBuyingPrice = el)"
            v-model="store.customerForm.buyingPrice"
            type="text"
            inputmode="decimal"
            class="form-control form-control-sm tabular"
            :class="{ 'input-dirty': store.isCustomerFieldDirty('buyingPrice'), 'input-zero': store.isZeroValue(store.customerForm.buyingPrice) }"
            placeholder="e.g. 24000 (your purchase cost — hidden from passbook)"
          >
          <div v-if="store.customerForm.id && !(Number(store.customerForm.buyingPrice) > 0)" class="small mt-1 fw-semibold" style="color: var(--warn-ink);">
            <i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>Buying price not filled yet — add it for accurate internal profit stats.
          </div>
          <div v-else-if="store.previewBuyingProfit.value" class="small mt-1 tabular" style="color: var(--ink-muted);">
            Est. true profit:
            <strong :style="{ color: store.previewBuyingProfit.value.totalProfit >= 0 ? 'var(--profit-ink)' : 'var(--danger-ink)' }">
              ৳ {{ store.formatTaka(store.previewBuyingProfit.value.totalProfit) }}
            </strong>
            <template v-if="store.previewBuyingProfit.value.retailMargin !== null">
              (Margin ৳ {{ store.formatTaka(store.previewBuyingProfit.value.retailMargin) }} + EMI ৳ {{ store.formatTaka(store.previewBuyingProfit.value.emiCharge) }})
            </template>
          </div>
        </div>

        <div class="emi-lock-wrap mb-3">
          <div v-if="!store.customerForm.planLocked" class="d-flex justify-content-end mb-1">
            <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" @click="store.customerForm.planLocked = true">
              <i class="bi bi-lock me-1" aria-hidden="true"></i>Lock
            </button>
          </div>
          <div :inert="store.customerForm.planLocked">
            <div class="form-section-ref">
              <div class="d-flex justify-content-between align-items-center">
                <span class="form-label fw-semibold small mb-0">Due &amp; reference details</span>
                <button
                  type="button"
                  class="btn btn-sm btn-link p-0 text-decoration-none fw-semibold"
                  style="color: var(--accent-brand);"
                  @click="store.customerForm.showRefFields = !store.customerForm.showRefFields"
                >
                  {{ store.customerForm.showRefFields ? 'Hide price & % reference' : 'Show price & % reference' }}
                </button>
              </div>

              <div v-if="store.customerForm.showRefFields" class="mt-2 pt-2 border-top" style="border-color: light-dark(#E6DEC8, #44556C) !important;">
                <div class="row g-2">
                  <div class="col-4">
                    <label for="calcMarket" class="form-label small mb-1">Market (৳)</label>
                    <input id="calcMarket" v-model="store.customerForm.marketPrice" type="text" inputmode="decimal" class="form-control form-control-sm tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('marketPrice'), 'input-zero': store.isZeroValue(store.customerForm.marketPrice) }" placeholder="0">
                  </div>
                  <div class="col-4">
                    <label for="calcDown" class="form-label small mb-1">Down (৳)</label>
                    <input id="calcDown" v-model="store.customerForm.downPayment" type="text" inputmode="decimal" class="form-control form-control-sm tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('downPayment'), 'input-zero': store.isZeroValue(store.customerForm.downPayment) }" placeholder="0">
                  </div>
                  <div class="col-4">
                    <label for="calcRate" class="form-label small mb-1">Rate (%)</label>
                    <input id="calcRate" v-model="store.customerForm.interestRate" type="text" inputmode="decimal" class="form-control form-control-sm tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('interestRate'), 'input-zero': store.isZeroValue(store.customerForm.interestRate) }" placeholder="0">
                  </div>
                  <div class="col-12 d-flex justify-content-between align-items-center pt-1">
                    <span class="small" style="color: var(--ink-muted);">Reference fields are saved with customer</span>
                    <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" @click="store.recalcFromCashPrice">
                      Recalculate due
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <hr class="form-section-divider">

            <div class="form-section-plan">
              <div class="mb-3">
                <label for="custTotalDue" class="form-label fw-semibold small mb-1">
                  Total installment due (after down payment, ৳) <span aria-hidden="true" style="color: var(--danger-ink);">*</span>
                </label>
                <input
                  id="custTotalDue"
                  :ref="(el) => (store.inputRefs.custTotalDue = el)"
                  v-model="store.customerForm.totalDue"
                  type="text"
                  inputmode="decimal"
                  class="form-control tabular fw-bold"
                  :class="{ 'input-dirty': store.isCustomerFieldDirty('totalDue'), 'input-zero': store.isZeroValue(store.customerForm.totalDue) }"
                  required
                  :aria-invalid="store.customerErrors.totalDue ? 'true' : null"
                  :aria-describedby="store.customerErrors.totalDue ? 'custTotalDueErr' : null"
                  @blur="store.validateCustomerField('totalDue')"
                  @input="store.clearCustomerError('totalDue')"
                >
                <div v-if="store.customerErrors.totalDue" id="custTotalDueErr" class="field-error">{{ store.customerErrors.totalDue }}</div>
              </div>

              <div class="row g-2">
                <div class="col-6">
                  <label for="custMonths" class="form-label fw-semibold small mb-1">Installment months</label>
                  <input id="custMonths" v-model.number="store.customerForm.months" type="number" min="1" max="24" class="form-control tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('months'), 'input-zero': store.isZeroValue(store.customerForm.months) }">
                </div>
                <div class="col-6">
                  <label for="custLmonth" class="form-label fw-semibold small mb-1">Last month (%)</label>
                  <input id="custLmonth" v-model.number="store.customerForm.lmonthPct" type="number" min="0" max="100" class="form-control tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('lmonthPct'), 'input-zero': store.isZeroValue(store.customerForm.lmonthPct) }">
                </div>
                <div class="col-12">
                  <div class="chip-row">
                    <button
                      v-for="m in [3, 4, 5, 6, 7, 8, 9]"
                      :key="m"
                      type="button"
                      class="chip-btn tabular"
                      :class="{ 'is-active': Number(store.customerForm.months) === m }"
                      @click="store.customerForm.months = m"
                    >
                      {{ m }}m
                    </button>
                    <button type="button" class="chip-btn tabular ms-auto" :class="{ 'is-active': Number(store.customerForm.lmonthPct) === 75 }" @click="store.customerForm.lmonthPct = 75">
                      Last 75%
                    </button>
                    <button type="button" class="chip-btn tabular" :class="{ 'is-active': Number(store.customerForm.lmonthPct) === 100 }" @click="store.customerForm.lmonthPct = 100">
                      Equal
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-if="store.customerForm.planLocked" class="emi-lock-overlay" aria-label="Imported plan fields locked">
            <button type="button" class="btn btn-sm emi-lock-edit-btn" @click="store.customerForm.planLocked = false">
              <i class="bi bi-pencil me-1" aria-hidden="true"></i>Edit
            </button>
          </div>
        </div>

        <div class="p-3 rounded-3 mb-3" style="background-color: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent-brand) 25%, transparent);">
          <div class="d-flex justify-content-between align-items-center small">
            <span>Month 1 EMI</span>
            <strong class="tabular">৳ {{ store.formatTaka(store.previewScheduleSummary.value.typical) }}</strong>
          </div>
          <div class="d-flex justify-content-between align-items-center small mt-1">
            <span>Last month EMI ({{ store.customerForm.lmonthPct }}%)</span>
            <strong class="tabular">৳ {{ store.formatTaka(store.previewScheduleSummary.value.last) }}</strong>
          </div>
          <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" style="border-color: color-mix(in srgb, var(--accent-brand) 22%, transparent) !important;">
            <button
              type="button"
              class="btn btn-sm btn-link p-0 text-decoration-none fw-semibold"
              style="color: var(--accent-text);"
              @click="store.customerForm.showScheduleEditor = !store.customerForm.showScheduleEditor"
            >
              <i class="bi me-1" :class="store.customerForm.showScheduleEditor ? 'bi-chevron-up' : 'bi-pencil-square'" aria-hidden="true"></i>
              {{ store.customerForm.showScheduleEditor ? 'Hide month cells' : 'Edit any month (' + store.customerForm.scheduleRows.length + ')' }}
            </button>
            <button v-if="store.customerForm.scheduleCustomized" type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" @click="store.resetScheduleToAuto">
              Reset auto split
            </button>
          </div>

          <div v-if="store.customerForm.showScheduleEditor" class="mt-2 pt-2 border-top" style="border-color: color-mix(in srgb, var(--accent-brand) 22%, transparent) !important;">
            <div v-for="(row, idx) in store.customerForm.scheduleRows" :key="row._key || idx" class="schedule-edit-row">
              <span class="small fw-semibold">Mo {{ idx + 1 }}</span>
              <input v-model="row.dueDate" type="date" class="form-control tabular" :class="{ 'input-dirty': store.isScheduleRowFieldDirty(idx, 'dueDate') }" :aria-label="'Month ' + (idx + 1) + ' due date'" @input="store.onScheduleCellDateInput">
              <input v-model.number="row.expected" type="number" min="0" class="form-control tabular fw-semibold" :class="{ 'input-dirty': store.isScheduleRowFieldDirty(idx, 'expected'), 'input-zero': store.isZeroValue(row.expected) }" :aria-label="'Month ' + (idx + 1) + ' amount'" @input="store.onScheduleCellAmountInput">
            </div>
            <div class="d-flex justify-content-between align-items-center small fw-bold pt-2 mt-1">
              <span>Schedule total</span>
              <span class="tabular">৳ {{ store.formatTaka(store.previewScheduleSummary.value.total) }}</span>
            </div>
          </div>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-6">
            <label for="custSaleDate" class="form-label fw-semibold small mb-1">Sale date</label>
            <input id="custSaleDate" v-model="store.customerForm.saleDate" type="date" class="form-control tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('saleDate') }" @change="store.onSaleDateChange">
          </div>
          <div class="col-6">
            <label for="custFirstDue" class="form-label fw-semibold small mb-1">First due date</label>
            <input id="custFirstDue" v-model="store.customerForm.firstDueDate" type="date" class="form-control tabular" :class="{ 'input-dirty': store.isCustomerFieldDirty('firstDueDate') }" @input="store.customerForm.firstDueTouched = true">
          </div>
        </div>

        <div class="mb-3">
          <label for="custAddress" class="form-label fw-semibold small mb-1">Address</label>
          <textarea id="custAddress" v-model="store.customerForm.address" rows="2" class="form-control" :class="{ 'input-dirty': store.isCustomerFieldDirty('address') }" autocomplete="street-address" placeholder="Village / Bazar / House"></textarea>
        </div>

        <div class="mb-1">
          <label for="custNotes" class="form-label fw-semibold small mb-1">Notes / Guarantor</label>
          <input id="custNotes" v-model="store.customerForm.notes" type="text" class="form-control" :class="{ 'input-dirty': store.isCustomerFieldDirty('notes') }" placeholder="Guarantor name, NID or remarks">
        </div>
      </div>

      <div class="dialog-footer">
        <button type="button" class="btn btn-outline-secondary" :disabled="store.saving.value" @click="store.closeDialog('customer')">Cancel</button>
        <button type="submit" class="btn btn-accent px-4" :disabled="store.saving.value">
          {{ store.saving.value ? 'Saving...' : store.customerForm.id ? 'Save changes' : 'Save customer' }}
        </button>
      </div>
    </form>
  </dialog>
</template>

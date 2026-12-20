<script setup>
import { useAppStore } from '../../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <dialog
    id="receiptDialog"
    :ref="(el) => (store.dialogRefs.receipt = el)"
    class="native-dialog"
    closedby="any"
    aria-labelledby="receiptDialogTitle"
  >
    <div class="dialog-header p-3 border-bottom d-flex align-items-center justify-content-between gap-2">
      <h2 id="receiptDialogTitle" class="h5 mb-0 fw-bold text-truncate">
        {{
          store.receiptState.mode === 'payment'
            ? store.receiptStrings.value.receiptTitle
            : store.receiptState.mode === 'passbook'
              ? store.receiptStrings.value.passbookTitle
              : store.receiptStrings.value.statementTitle
        }}
      </h2>
      <div class="d-flex align-items-center gap-2 flex-shrink-0">
        <div v-if="store.receiptState.mode !== 'payment'" class="btn-group btn-group-sm" role="group" aria-label="Document view">
          <button type="button" class="btn" :class="store.receiptState.mode === 'ledger' ? 'btn-accent' : 'btn-outline-secondary'" @click="store.receiptState.mode = 'ledger'">Statement</button>
          <button type="button" class="btn" :class="store.receiptState.mode === 'passbook' ? 'btn-accent' : 'btn-outline-secondary'" @click="store.receiptState.mode = 'passbook'">Passbook</button>
        </div>
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary fw-semibold"
          :aria-label="store.lang.value === 'en' ? 'Switch receipt language to Bengali' : 'Switch receipt language to English'"
          @click="store.setLang(store.lang.value === 'en' ? 'bn' : 'en')"
        >
          {{ store.lang.value === 'en' ? 'বাংলা' : 'EN' }}
        </button>
        <button type="button" class="btn-close" aria-label="Close" @click="store.closeDialog('receipt')"></button>
      </div>
    </div>

    <div v-if="store.receiptLedger.value" class="dialog-body">
      <div class="printable-receipt">
        <div class="d-flex align-items-start justify-content-between gap-2">
          <div>
            <div class="fw-bold fs-6">{{ store.settings.shopName || store.DEFAULT_SHOP_NAME }}</div>
            <div class="small" style="color: #52607A;">
              {{
                store.receiptState.mode === 'payment'
                  ? store.receiptStrings.value.receiptSubtitle
                  : store.receiptState.mode === 'passbook'
                    ? store.receiptStrings.value.passbookSubtitle
                    : store.receiptStrings.value.statementSubtitle
              }}
            </div>
            <div class="small tabular" style="color: #52607A;">{{ store.receiptStrings.value.date }}: {{ store.formatShortDate(store.today.value) }}</div>
          </div>
          <span
            v-if="store.receiptState.mode === 'passbook'"
            class="passbook-stamp"
            :class="store.receiptLedger.value.remainingDue === 0 ? 'is-paid' : store.receiptLedger.value.overdueAmount > 0 ? 'is-overdue' : 'is-active'"
          >
            {{
              store.receiptLedger.value.remainingDue === 0
                ? store.receiptStrings.value.stampPaid
                : store.receiptLedger.value.overdueAmount > 0
                  ? store.receiptStrings.value.stampOverdue
                  : store.receiptStrings.value.stampActive
            }}
          </span>
        </div>

        <div class="receipt-divider"></div>

        <div class="receipt-line">
          <span>{{ store.receiptStrings.value.customer }}</span>
          <strong>{{ store.receiptLedger.value.customer.name }}</strong>
        </div>
        <div v-if="store.receiptLedger.value.customer.phone" class="receipt-line">
          <span>{{ store.receiptStrings.value.phone }}</span>
          <span class="tabular">{{ store.phoneInfo(store.receiptLedger.value.customer.phone)?.display || store.receiptLedger.value.customer.phone }}</span>
        </div>
        <div class="receipt-line">
          <span>{{ store.receiptStrings.value.item }}</span>
          <span>{{ store.receiptLedger.value.customer.product }}</span>
        </div>
        <template v-if="store.receiptState.mode === 'passbook'">
          <div class="receipt-line small" style="color: #52607A;">
            <span>{{ store.receiptStrings.value.saleDate }}</span>
            <span class="tabular">{{ store.formatShortDate(store.receiptLedger.value.customer.saleDate) }} · {{ store.receiptLedger.value.customer.months }} {{ store.receiptStrings.value.monthsUnit }}</span>
          </div>
          <div v-if="Number(store.receiptLedger.value.customer.marketPrice) > 0" class="receipt-line small" style="color: #52607A;">
            <span>{{ store.receiptStrings.value.marketPrice }}</span>
            <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.customer.marketPrice) }}</span>
          </div>
          <div v-if="store.getCustomerTotalEmiPrice(store.receiptLedger.value.customer) > 0" class="receipt-line small fw-semibold">
            <span>{{ store.receiptStrings.value.totalEmiPrice }}</span>
            <span class="tabular">৳ {{ store.formatTaka(store.getCustomerTotalEmiPrice(store.receiptLedger.value.customer)) }}</span>
          </div>
          <div v-if="Number(store.receiptLedger.value.customer.downPayment) > 0" class="receipt-line small" style="color: #52607A;">
            <span>{{ store.receiptStrings.value.downPayment }}</span>
            <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.customer.downPayment) }}</span>
          </div>
        </template>

        <div class="receipt-divider"></div>

        <template v-if="store.receiptState.mode === 'payment' && store.receiptState.payment">
          <div class="receipt-line">
            <span>{{ store.receiptStrings.value.paidAmount }}</span>
            <strong class="tabular">৳ {{ store.formatTaka(store.receiptState.payment.amount) }}</strong>
          </div>
          <div class="receipt-line">
            <span>{{ store.receiptStrings.value.paymentDate }}</span>
            <span class="tabular">{{ store.formatShortDate(store.receiptState.payment.paymentDate) }}</span>
          </div>
          <div v-if="store.receiptState.payment.note" class="receipt-line">
            <span>{{ store.receiptStrings.value.note }}</span>
            <span>{{ store.receiptState.payment.note }}</span>
          </div>
          <div class="receipt-divider"></div>
        </template>

        <div class="receipt-line">
          <span>{{ store.receiptStrings.value.totalDue }}</span>
          <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.customer.totalDue) }}</span>
        </div>
        <div class="receipt-line">
          <span>{{ store.receiptStrings.value.totalPaid }}</span>
          <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.totalPaid) }}</span>
        </div>
        <div v-if="store.receiptState.mode === 'passbook' && store.receiptLedger.value.dueTillToday > 0" class="receipt-line fw-semibold" style="color: #B91C1C;">
          <span>{{ store.receiptStrings.value.currentDue }}</span>
          <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.dueTillToday) }}</span>
        </div>
        <div class="receipt-line fw-bold fs-6 mt-1">
          <span>{{ store.receiptStrings.value.remainingDue }}</span>
          <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.remainingDue) }}</span>
        </div>
        <div v-if="store.receiptLedger.value.nextDue" class="receipt-line small mt-1" style="color: #52607A;">
          <span>{{ store.receiptStrings.value.nextDue }}</span>
          <span class="tabular">৳ {{ store.formatTaka(store.receiptLedger.value.nextDue.due) }} ({{ store.formatShortDate(store.receiptLedger.value.nextDue.dueDate) }})</span>
        </div>

        <template v-if="store.receiptState.mode === 'passbook'">
          <div class="receipt-divider"></div>
          <div class="fw-semibold small mb-1">{{ store.receiptStrings.value.emiSchedule }}</div>
          <table class="passbook-table tabular">
            <thead>
              <tr>
                <th scope="col">{{ store.receiptStrings.value.colNo }}</th>
                <th scope="col">{{ store.receiptStrings.value.colDueDate }}</th>
                <th scope="col" class="text-end">{{ store.receiptStrings.value.colEmi }}</th>
                <th scope="col" class="text-end">{{ store.receiptStrings.value.colPaid }}</th>
                <th scope="col" class="text-end">{{ store.receiptStrings.value.colStatus }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in store.receiptLedger.value.schedule" :key="row.index">
                <td>{{ row.index }}</td>
                <td>{{ store.formatShortDate(row.dueDate) }}</td>
                <td class="text-end">৳{{ store.formatTaka(row.expected) }}</td>
                <td class="text-end">৳{{ store.formatTaka(row.paid) }}</td>
                <td
                  class="text-end fw-semibold"
                  :style="{
                    color:
                      row.state === 'paid'
                        ? '#15803D'
                        : row.isOverdue
                          ? '#B91C1C'
                          : row.state === 'partial' || row.isDueToday
                            ? '#B45309'
                            : '#52607A'
                  }"
                >
                  {{
                    row.state === 'paid'
                      ? store.receiptStrings.value.paid
                      : row.isOverdue
                        ? store.receiptStrings.value.overdue
                        : row.state === 'partial'
                          ? store.receiptStrings.value.partial
                          : row.isDueToday
                            ? store.receiptStrings.value.dueToday
                            : store.receiptStrings.value.upcoming
                  }}
                </td>
              </tr>
            </tbody>
          </table>
        </template>

        <template v-if="store.receiptState.mode !== 'payment' && store.receiptLedger.value.paymentsDesc.length">
          <div class="receipt-divider"></div>
          <div class="fw-semibold small mb-1">
            {{ store.receiptState.mode === 'passbook' ? store.receiptStrings.value.paymentHistory : store.receiptStrings.value.recentPayments }}
          </div>
          <div
            v-for="p in (store.receiptState.mode === 'passbook' ? store.receiptLedger.value.paymentsDesc : store.receiptLedger.value.paymentsDesc.slice(0, 5))"
            :key="p.id"
            class="mb-1"
          >
            <div class="receipt-line small">
              <span class="tabular">{{ store.formatShortDate(p.paymentDate) }}</span>
              <span class="tabular">৳ {{ store.formatTaka(p.amount) }}</span>
            </div>
            <div v-if="p.note" class="small" style="color: #52607A; font-size: 0.72rem; line-height: 1.25;">{{ p.note }}</div>
          </div>
        </template>
        <div v-else-if="store.receiptState.mode === 'passbook'" class="small mt-2" style="color: #52607A;">
          {{ store.receiptStrings.value.noPayments }}
        </div>

        <div class="receipt-divider"></div>
        <div v-if="store.receiptState.mode === 'passbook'" class="passbook-sig">
          <span>{{ store.receiptStrings.value.signature }}</span>
          <span>{{ store.receiptStrings.value.thankYou }}</span>
        </div>
        <div v-else class="text-center small" style="color: #52607A;">{{ store.receiptStrings.value.thankYou }}</div>
      </div>
    </div>

    <div v-if="store.receiptLedger.value" class="dialog-footer receipt-dialog-footer flex-wrap">
      <button type="button" class="btn btn-success flex-grow-1" :disabled="store.receiptExporting.value" @click="store.shareReceiptImage">
        <i class="bi bi-whatsapp me-1" aria-hidden="true"></i>{{ store.receiptExporting.value ? 'Preparing...' : 'Share Image' }}
      </button>
      <button type="button" class="btn btn-accent flex-grow-1" :disabled="store.receiptExporting.value" @click="store.downloadReceiptJpg">
        <i class="bi bi-file-earmark-image me-1" aria-hidden="true"></i>{{ store.receiptExporting.value ? 'Saving...' : 'Save JPG' }}
      </button>
      <button type="button" class="btn btn-outline-secondary flex-grow-1" @click="store.copyReceipt">
        <i class="bi bi-clipboard me-1" aria-hidden="true"></i>Copy
      </button>
      <a
        v-if="store.phoneInfo(store.receiptLedger.value.customer.phone)"
        :href="store.whatsAppReceiptUrl.value"
        target="_blank"
        rel="noopener noreferrer"
        class="btn btn-outline-success flex-grow-1"
      >
        <i class="bi bi-chat-text me-1" aria-hidden="true"></i>WA Text
      </a>
    </div>
  </dialog>
</template>

<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <section role="tabpanel" aria-labelledby="tab-alerts">
    <div class="ledger-card p-3 mb-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex flex-wrap align-items-center gap-3 small tabular">
          <span class="fw-bold">
            <i class="bi bi-calendar2-check me-1" aria-hidden="true"></i>Daily Closing
            <span class="fw-normal ms-1" style="color: var(--ink-muted);">{{ store.formatShortDate(store.dailyClosingSummary.value.todayIso) }}</span>
          </span>
          <span>
            Today: <strong style="color: var(--profit-ink);">৳ {{ store.formatTaka(store.dailyClosingSummary.value.collectedToday) }}</strong>
            <span style="color: var(--ink-muted);"> ({{ store.dailyClosingSummary.value.paymentsTodayCount }})</span>
          </span>
          <span>
            Overdue: <strong style="color: var(--danger-ink);">{{ store.dailyClosingSummary.value.overdueCount }} · ৳ {{ store.formatTaka(store.dailyClosingSummary.value.overdueTotal) }}</strong>
          </span>
          <span>
            Due tomorrow: <strong style="color: var(--warn-ink);">{{ store.dailyClosingSummary.value.dueTomorrowCount }} · ৳ {{ store.formatTaka(store.dailyClosingSummary.value.dueTomorrowTotal) }}</strong>
          </span>
        </div>
        <div class="d-flex align-items-center gap-2 flex-shrink-0">
          <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" @click="store.copyDailyClosingSummary">
            <i class="bi bi-clipboard me-1" aria-hidden="true"></i>Copy
          </button>
          <a
            :href="store.dailyClosingWhatsAppUrl.value"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-sm btn-outline-success py-0 px-2"
          >
            <i class="bi bi-whatsapp me-1" aria-hidden="true"></i>WhatsApp
          </a>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-12 col-lg-6">
        <div class="ledger-card h-100">
          <div class="ledger-card-head d-flex align-items-center justify-content-between">
            <h2 class="h6 mb-0" style="color: var(--danger-ink);">
              <i class="bi bi-exclamation-triangle me-2" aria-hidden="true"></i>Overdue ({{ store.overdueLedgers.value.length }})
            </h2>
            <span class="small fw-bold tabular" style="color: var(--danger-ink);">৳ {{ store.formatTaka(store.metrics.value.overdueTotal) }}</span>
          </div>
          <div v-if="store.overdueLedgers.value.length === 0" class="p-4 text-center small" style="color: var(--ink-muted);">
            <i class="bi bi-check-circle fs-3 d-block mb-1" style="color: var(--profit-ink);" aria-hidden="true"></i>
            All caught up — no overdue installments.
          </div>
          <div v-for="item in store.overdueLedgers.value" :key="item.customer.id" class="ledger-row">
            <div class="min-w-0">
              <div class="d-flex align-items-center gap-2 flex-wrap">
                <button type="button" class="btn btn-link p-0 fw-bold text-decoration-none text-start" style="color: var(--ink);" @click="store.openDetailDialog(item.customer.id)">
                  {{ item.customer.name }}
                </button>
                <span class="status-pill status-overdue">{{ item.overdueDays }}d late</span>
              </div>
              <div class="small text-truncate" style="color: var(--ink-muted);">{{ item.customer.product }}</div>
              <div class="small num mt-1">
                Overdue: <strong style="color: var(--danger-ink);">৳ {{ store.formatTaka(item.overdueAmount) }}</strong>
                <span v-if="item.dueTodayAmount > 0"> · Today: ৳ {{ store.formatTaka(item.dueTodayAmount) }}</span>
                <span style="color: var(--ink-muted);"> · Total left: ৳ {{ store.formatTaka(item.remainingDue) }}</span>
              </div>
            </div>
            <div class="d-flex align-items-center gap-1 flex-shrink-0">
              <button type="button" class="btn btn-sm btn-accent" @click="store.openPaymentDialog(item.customer.id)">Collect</button>
              <a v-if="store.phoneInfo(item.customer.phone)" :href="'tel:' + store.phoneInfo(item.customer.phone).tel" class="btn btn-sm btn-outline-secondary" :aria-label="'Call ' + item.customer.name">
                <i class="bi bi-telephone"></i>
              </a>
              <a v-if="store.phoneInfo(item.customer.phone)" :href="store.whatsAppReminderUrl(item)" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-success" :aria-label="'WhatsApp ' + item.customer.name">
                <i class="bi bi-whatsapp"></i>
              </a>
            </div>
          </div>
        </div>
      </div>

      <div class="col-12 col-lg-6">
        <div class="ledger-card h-100">
          <div class="ledger-card-head d-flex align-items-center justify-content-between">
            <h2 class="h6 mb-0" style="color: var(--warn-ink);">
              <i class="bi bi-clock me-2" aria-hidden="true"></i>Due Today &amp; Next 7 Days ({{ store.dueSoonLedgers.value.length }})
            </h2>
            <span class="small fw-bold tabular" style="color: var(--warn-ink);">৳ {{ store.formatTaka(store.metrics.value.dueSoonTotal) }}</span>
          </div>
          <div v-if="store.dueSoonLedgers.value.length === 0" class="p-4 text-center small" style="color: var(--ink-muted);">
            No upcoming installments due within the next 7 days.
          </div>
          <div v-for="item in store.dueSoonLedgers.value" :key="item.customer.id" class="ledger-row">
            <div class="min-w-0">
              <div class="d-flex align-items-center gap-2 flex-wrap">
                <button type="button" class="btn btn-link p-0 fw-bold text-decoration-none text-start" style="color: var(--ink);" @click="store.openDetailDialog(item.customer.id)">
                  {{ item.customer.name }}
                </button>
                <span class="status-pill" :class="item.nextDue?.isDueToday ? 'status-today' : 'status-soon'">
                  {{ item.nextDue?.isDueToday ? 'Due today' : 'In ' + item.nextDue?.daysDiff + 'd' }}
                </span>
              </div>
              <div class="small text-truncate" style="color: var(--ink-muted);">{{ item.customer.product }}</div>
              <div class="small num mt-1">
                Due: <strong>৳ {{ store.formatTaka(item.nextDue ? item.nextDue.due : 0) }}</strong>
                <span style="color: var(--ink-muted);"> on {{ store.formatShortDate(item.nextDue ? item.nextDue.dueDate : '') }}</span>
              </div>
            </div>
            <div class="d-flex align-items-center gap-1 flex-shrink-0">
              <button type="button" class="btn btn-sm btn-accent" @click="store.openPaymentDialog(item.customer.id)">Collect</button>
              <a v-if="store.phoneInfo(item.customer.phone)" :href="store.whatsAppReminderUrl(item)" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-success" :aria-label="'WhatsApp ' + item.customer.name">
                <i class="bi bi-whatsapp"></i>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

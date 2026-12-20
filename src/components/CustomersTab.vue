<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <section role="tabpanel" aria-labelledby="tab-customers">
    <div v-if="store.missingBuyingPriceLedgers.value.length > 0" class="missing-cost-banner mb-3" role="status">
      <div class="d-flex align-items-center gap-2 min-w-0">
        <i class="bi bi-exclamation-triangle-fill flex-shrink-0" aria-hidden="true"></i>
        <span class="small">
          <strong>{{ store.missingBuyingPriceLedgers.value.length }}</strong>
          past {{ store.missingBuyingPriceLedgers.value.length === 1 ? 'entry is' : 'entries are' }} missing <strong>Buying price</strong> (internal cost for profit stats).
        </span>
      </div>
      <div class="d-flex align-items-center gap-2 flex-shrink-0">
        <button type="button" class="btn btn-sm btn-warning fw-semibold" @click="store.openNextMissingBuyingPrice">
          Fill next
        </button>
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary"
          @click="store.filter.value = store.filter.value === 'missing_buying' ? 'all' : 'missing_buying'"
        >
          {{ store.filter.value === 'missing_buying' ? 'Show all' : 'Show missing' }}
        </button>
      </div>
    </div>

    <div class="ledger-card">
      <div class="ledger-card-head d-flex flex-column gap-2">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <h2 id="customers-table-title" class="h6 mb-0">
            <i class="bi bi-people me-2" aria-hidden="true"></i>Customer Dues ({{ store.filteredLedgers.value.length }})
          </h2>
          <div class="d-flex align-items-center gap-2">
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
            <button type="button" class="btn btn-sm btn-accent d-none d-md-inline-flex align-items-center gap-1" @click="store.openNewCustomerDialog">
              <i class="bi bi-person-plus" aria-hidden="true"></i>Add customer
            </button>
          </div>
        </div>

        <div class="row g-2 align-items-center">
          <div class="col-8 col-md-9">
            <search aria-label="Search customers">
              <div class="input-group input-group-sm">
                <span class="input-group-text"><i class="bi bi-search" aria-hidden="true"></i></span>
                <input
                  v-model="store.searchQuery.value"
                  type="search"
                  class="form-control"
                  placeholder="Search name, phone, item..."
                  aria-label="Search customers by name, phone, or product"
                  autocorrect="off"
                  spellcheck="false"
                >
                <button v-if="store.searchQuery.value" type="button" class="btn btn-outline-secondary" aria-label="Clear search" @click="store.searchQuery.value = ''">
                  <i class="bi bi-x-lg"></i>
                </button>
              </div>
            </search>
          </div>
          <div class="col-4 col-md-3">
            <select v-model="store.sortBy.value" class="form-select form-select-sm" aria-label="Sort customers">
              <option value="priority">Priority</option>
              <option value="due_desc">Highest due</option>
              <option value="name">Name</option>
            </select>
          </div>
          <div class="col-12">
            <div class="filter-pills" role="group" aria-label="Filter by status">
              <button type="button" class="filter-pill" :class="{ 'is-active': store.filter.value === 'all' }" :aria-pressed="store.filter.value === 'all'" @click="store.filter.value = 'all'">
                All <span class="tabular">({{ store.customerFilterCounts.value.all }})</span>
              </button>
              <button type="button" class="filter-pill" :class="{ 'is-active': store.filter.value === 'active' }" :aria-pressed="store.filter.value === 'active'" @click="store.filter.value = 'active'">
                Active <span class="tabular">({{ store.customerFilterCounts.value.active }})</span>
              </button>
              <button type="button" class="filter-pill" :class="{ 'is-overdue-active': store.filter.value === 'overdue' }" :aria-pressed="store.filter.value === 'overdue'" @click="store.filter.value = 'overdue'">
                Overdue <span class="tabular">({{ store.customerFilterCounts.value.overdue }})</span>
              </button>
              <button type="button" class="filter-pill" :class="{ 'is-active': store.filter.value === 'due_today' }" :aria-pressed="store.filter.value === 'due_today'" @click="store.filter.value = 'due_today'">
                Due today <span class="tabular">({{ store.customerFilterCounts.value.due_today }})</span>
              </button>
              <button type="button" class="filter-pill" :class="{ 'is-active': store.filter.value === 'due_week' }" :aria-pressed="store.filter.value === 'due_week'" @click="store.filter.value = 'due_week'">
                Due this week <span class="tabular">({{ store.customerFilterCounts.value.due_week }})</span>
              </button>
              <button type="button" class="filter-pill" :class="{ 'is-active': store.filter.value === 'due_month' }" :aria-pressed="store.filter.value === 'due_month'" @click="store.filter.value = 'due_month'">
                Due this month <span class="tabular">({{ store.customerFilterCounts.value.due_month }})</span>
              </button>
              <button type="button" class="filter-pill" :class="{ 'is-active': store.filter.value === 'paid' }" :aria-pressed="store.filter.value === 'paid'" @click="store.filter.value = 'paid'">
                Paid <span class="tabular">({{ store.customerFilterCounts.value.paid }})</span>
              </button>
              <button
                v-if="store.customerFilterCounts.value.missing_buying > 0 || store.filter.value === 'missing_buying'"
                type="button"
                class="filter-pill"
                :class="{ 'is-overdue-active': store.filter.value === 'missing_buying' }"
                :aria-pressed="store.filter.value === 'missing_buying'"
                @click="store.filter.value = 'missing_buying'"
              >
                <i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>Missing cost <span class="tabular">({{ store.customerFilterCounts.value.missing_buying }})</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        class="table-wrap"
        :class="{ 'mobile-cards': store.mobileTableView.value === 'cards' }"
        tabindex="0"
        role="region"
        aria-labelledby="customers-table-title"
      >
        <table class="table table-hover align-middle mb-0 small">
          <caption class="visually-hidden">Customer installment due list</caption>
          <thead>
            <tr>
              <th scope="col">Customer</th>
              <th scope="col">Item</th>
              <th scope="col">Status</th>
              <th scope="col">Next Due</th>
              <th scope="col" class="text-end">Paid / Total</th>
              <th scope="col" class="text-end">Remaining Due</th>
              <th scope="col" class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in store.filteredLedgers.value" :key="item.customer.id">
              <th scope="row" class="fw-semibold">
                <div class="d-flex align-items-center justify-content-between gap-2">
                  <button
                    type="button"
                    class="btn btn-link p-0 text-start fw-bold text-decoration-none"
                    style="color: var(--ink);"
                    @click="store.openDetailDialog(item.customer.id)"
                  >
                    {{ item.customer.name }}
                  </button>
                  <span class="status-pill card-only-badge" :class="store.statusBadgeClass(item)">{{ store.statusBadgeText(item) }}</span>
                </div>
                <div v-if="item.customer.phone" class="small fw-normal tabular" style="color: var(--ink-muted);">
                  {{ store.phoneInfo(item.customer.phone)?.display || item.customer.phone }}
                </div>
              </th>
              <td data-label="Item">
                <div>{{ item.customer.product }}</div>
                <button
                  v-if="!(Number(item.customer.buyingPrice) > 0)"
                  type="button"
                  class="missing-cost-chip mt-1"
                  @click="store.openEditCustomerDialog(item.customer, true)"
                >
                  <i class="bi bi-exclamation-triangle me-1" aria-hidden="true"></i>Add buying price
                </button>
              </td>
              <td data-label="Status" class="status-col">
                <span class="status-pill" :class="store.statusBadgeClass(item)">{{ store.statusBadgeText(item) }}</span>
              </td>
              <td data-label="Next Due" class="num">
                <template v-if="item.nextDue">
                  ৳ {{ store.formatTaka(item.nextDue.due) }} · {{ store.formatShortDate(item.nextDue.dueDate) }}
                </template>
                <span v-else style="color: var(--ink-muted);">All cleared</span>
              </td>
              <td data-label="Paid / Total" class="text-end num">
                ৳ {{ store.formatTaka(item.totalPaid) }} / {{ store.formatTaka(item.customer.totalDue) }}
              </td>
              <td data-label="Remaining Due" class="text-end num fw-bold fs-6">
                ৳ {{ store.formatTaka(item.remainingDue) }}
              </td>
              <td data-label="Actions" class="text-end">
                <div class="d-inline-flex flex-wrap justify-content-end gap-1">
                  <button
                    v-if="item.remainingDue > 0"
                    type="button"
                    class="btn btn-sm btn-collect"
                    @click="store.openPaymentDialog(item.customer.id)"
                  >
                    <i class="bi bi-cash-coin me-1" aria-hidden="true"></i>Collect
                  </button>
                  <a
                    v-if="store.phoneInfo(item.customer.phone)"
                    :href="'tel:' + store.phoneInfo(item.customer.phone).tel"
                    class="btn btn-sm btn-outline-secondary"
                    :aria-label="'Call ' + item.customer.name"
                    title="Call"
                  >
                    <i class="bi bi-telephone" aria-hidden="true"></i>
                  </a>
                  <a
                    v-if="store.phoneInfo(item.customer.phone) && item.remainingDue > 0"
                    :href="store.whatsAppReminderUrl(item)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-sm btn-outline-success"
                    :aria-label="'WhatsApp reminder to ' + item.customer.name"
                    title="WhatsApp reminder"
                  >
                    <i class="bi bi-whatsapp" aria-hidden="true"></i>
                  </a>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    title="Open ledger"
                    @click="store.openDetailDialog(item.customer.id)"
                  >
                    <i class="bi bi-journal-text" aria-hidden="true"></i>
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="store.filteredLedgers.value.length === 0" class="empty-row">
              <td colspan="7" class="text-center py-5">
                <template v-if="store.ledgers.value.length === 0">
                  <div class="fw-bold mb-1">No customers in {{ store.modeLabel.value }}</div>
                  <p class="small mb-3" style="color: var(--ink-muted);">
                    Add a customer manually<template v-if="store.isLocalDev"> or switch to Test Data to explore sample accounts</template>.
                  </p>
                  <div class="d-flex justify-content-center gap-2 flex-wrap">
                    <button type="button" class="btn btn-sm btn-accent" @click="store.openNewCustomerDialog">
                      <i class="bi bi-person-plus me-1"></i>Add first customer
                    </button>
                    <button v-if="store.isLocalDev && store.appMode.value === 'live'" type="button" class="btn btn-sm btn-outline-secondary" @click="store.useDemoMode">
                      Open Test Data
                    </button>
                  </div>
                </template>
                <template v-else>
                  <p class="small mb-2" style="color: var(--ink-muted);">No customers match this search or filter.</p>
                  <button type="button" class="btn btn-sm btn-outline-secondary" @click="store.searchQuery.value = ''; store.filter.value = 'all'">
                    Show all customers
                  </button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

import { computed, ref } from 'vue'
import { IS_LOCAL_HOST } from '../utils/constants.js'
import {
  computeCustomerLedger,
  computeDashboardMetrics,
  matchesCustomerFilter
} from '../utils/ledger.js'

export function createCustomersStore({
  today,
  appMode,
  activeCustomers,
  activePayments,
  saving,
  dialogRefs,
  resetDialogScroll,
  closeDialog,
  callAppsScript,
  showToast
}) {
  const searchQuery = ref('')
  const filter = ref('all')
  const sortBy = ref('priority')

  const ledgers = computed(() =>
    activeCustomers.value.map((c) => computeCustomerLedger(c, activePayments.value, today.value))
  )
  const metrics = computed(() =>
    computeDashboardMetrics(ledgers.value, activePayments.value, today.value)
  )
  const collectionPct = computed(() => {
    if (metrics.value.totalFinanced <= 0) return 0
    return Math.min(100, Math.round((metrics.value.totalCollected / metrics.value.totalFinanced) * 100))
  })

  const customerFilterCounts = computed(() => {
    const t = today.value
    const list = ledgers.value
    const keys = ['all', 'active', 'overdue', 'due_today', 'due_week', 'due_month', 'paid', 'missing_buying']
    const counts = Object.create(null)
    keys.forEach((k) => {
      counts[k] = 0
    })
    for (let i = 0; i < list.length; i++) {
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        const k = keys[kIdx]
        if (matchesCustomerFilter(list[i], k, t)) counts[k]++
      }
    }
    return counts
  })

  const filteredLedgers = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    const t = today.value
    const items = ledgers.value.filter((item) => {
      if (!matchesCustomerFilter(item, filter.value, t)) return false
      if (!q) return true
      const c = item.customer
      return (
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q) ||
        String(c.product || '').toLowerCase().includes(q) ||
        String(c.address || '').toLowerCase().includes(q)
      )
    })

    const rank = { overdue: 0, due_soon: 1, upcoming: 2, paid: 3 }
    return items.slice().sort((a, b) => {
      if (sortBy.value === 'due_desc') return b.remainingDue - a.remainingDue
      if (sortBy.value === 'name') return String(a.customer.name).localeCompare(String(b.customer.name))
      const ra = rank[a.statusCategory] ?? 2
      const rb = rank[b.statusCategory] ?? 2
      if (ra !== rb) return ra - rb
      if (a.statusCategory === 'overdue' && b.overdueDays !== a.overdueDays) {
        return b.overdueDays - a.overdueDays
      }
      const da = a.nextDue ? a.nextDue.dueDate : '9999-12-31'
      const db = b.nextDue ? b.nextDue.dueDate : '9999-12-31'
      if (da !== db) return da < db ? -1 : 1
      return b.remainingDue - a.remainingDue
    })
  })

  const overdueLedgers = computed(() =>
    ledgers.value
      .filter((l) => l.statusCategory === 'overdue')
      .slice()
      .sort((a, b) => b.overdueDays - a.overdueDays)
  )
  const dueSoonLedgers = computed(() =>
    ledgers.value
      .filter((l) => l.statusCategory === 'due_soon')
      .slice()
      .sort((a, b) => {
        const da = a.nextDue ? a.nextDue.dueDate : '9999-12-31'
        const db = b.nextDue ? b.nextDue.dueDate : '9999-12-31'
        return da < db ? -1 : 1
      })
  )

  const customerById = computed(() => {
    const map = Object.create(null)
    activeCustomers.value.forEach((c) => {
      map[c.id] = c
    })
    return map
  })

  const missingBuyingPriceLedgers = computed(() =>
    ledgers.value.filter((l) => !(Number(l.customer?.buyingPrice) > 0))
  )

  // Detail dialog state
  const detailCustomerId = ref('')
  const detailTab = ref('schedule')
  const confirmDeleteCustomerId = ref(null)

  const detailLedger = computed(
    () => ledgers.value.find((l) => l.customer.id === detailCustomerId.value) || null
  )

  const detailDealInfo = computed(() => {
    if (!detailLedger.value) return null
    const c = detailLedger.value.customer
    const marketPrice = Math.max(0, Math.round(Number(c.marketPrice) || 0))
    const buyingPrice = Math.max(0, Math.round(Number(c.buyingPrice) || 0))
    const downPayment = Math.max(0, Math.round(Number(c.downPayment) || 0))
    const hasRate =
      c.interestRate !== '' &&
      c.interestRate !== undefined &&
      c.interestRate !== null &&
      Number.isFinite(Number(c.interestRate))
    const interestRate = hasRate ? Number(c.interestRate) : ''
    const downPct = marketPrice > 0 && downPayment > 0 ? Math.round((downPayment / marketPrice) * 100) : 0
    const principal = marketPrice > 0 ? Math.max(0, marketPrice - downPayment) : 0
    const charge = marketPrice > 0 ? Math.max(0, c.totalDue - principal) : 0
    const totalPrice = marketPrice > 0 ? downPayment + c.totalDue : 0
    const retailMargin = buyingPrice > 0 && marketPrice > 0 ? marketPrice - buyingPrice : null
    const trueTotalProfit = buyingPrice > 0 ? downPayment + c.totalDue - buyingPrice : null
    const hasCustomSchedule = Array.isArray(c.customSchedule) && c.customSchedule.length > 0
    return {
      marketPrice,
      buyingPrice,
      hasBuyingPrice: buyingPrice > 0,
      retailMargin,
      trueTotalProfit,
      downPayment,
      downPct,
      principal,
      charge,
      totalPrice,
      hasRate,
      interestRate,
      hasCustomSchedule
    }
  })

  async function deleteCustomer(customerId) {
    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (saving.value) return
      saving.value = true
      try {
        await callAppsScript({ action: 'deleteCustomer', customerId })
        confirmDeleteCustomerId.value = null
        activeCustomers.value = activeCustomers.value.filter((c) => c.id !== customerId)
        activePayments.value = activePayments.value.filter((p) => p.customerId !== customerId)
        closeDialog('detail')
        showToast('Customer deleted', 'info')
      } catch (err) {
        showToast(`Could not delete customer from Google Sheet: ${err?.message || err}`, 'error')
      } finally {
        saving.value = false
      }
      return
    }
    confirmDeleteCustomerId.value = null
    activeCustomers.value = activeCustomers.value.filter((c) => c.id !== customerId)
    activePayments.value = activePayments.value.filter((p) => p.customerId !== customerId)
    closeDialog('detail')
    showToast('Customer deleted', 'info')
  }

  function openDetailDialog(customerId, onOpen) {
    detailCustomerId.value = customerId
    detailTab.value = 'schedule'
    confirmDeleteCustomerId.value = null
    onOpen?.()
    dialogRefs.detail?.showModal()
    resetDialogScroll(dialogRefs.detail)
  }

  return {
    searchQuery,
    filter,
    sortBy,
    ledgers,
    metrics,
    collectionPct,
    customerFilterCounts,
    filteredLedgers,
    overdueLedgers,
    dueSoonLedgers,
    customerById,
    missingBuyingPriceLedgers,
    detailCustomerId,
    detailTab,
    detailLedger,
    detailDealInfo,
    confirmDeleteCustomerId,
    deleteCustomer,
    openDetailDialog
  }
}

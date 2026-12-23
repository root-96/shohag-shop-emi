import { describe, it, expect } from 'vitest'
import { computed, ref } from 'vue'
import { createPaymentsStore } from '../src/composables/usePayments.js'

function makeStore() {
  const today = ref('2026-12-17')
  const appMode = ref('demo')
  const activePayments = ref([
    { id: 'p1', customerId: 'c1', amount: 5000, paymentDate: '2026-12-17', method: 'Cash', note: 'Today EMI', createdAt: '2026-12-17T10:00:00Z' },
    { id: 'p2', customerId: 'c2', amount: 3000, paymentDate: '2026-12-12', method: 'bKash', note: 'Dec installment', createdAt: '2026-12-12T10:00:00Z' },
    { id: 'p3', customerId: 'c1', amount: 4000, paymentDate: '2026-11-20', method: 'Nagad', note: 'Nov payment', createdAt: '2026-11-20T10:00:00Z' },
    { id: 'p4', customerId: 'c2', amount: 2500, paymentDate: '2025-12-05', method: 'Cash', note: 'Last year', createdAt: '2025-12-05T10:00:00Z' }
  ])
  const customerById = computed(() => ({
    c1: { id: 'c1', name: 'Rafiqul Islam', product: 'Walton Fridge' },
    c2: { id: 'c2', name: 'Tanvir Ahmed', product: 'Vision TV' }
  }))
  const ledgers = computed(() => [])
  return createPaymentsStore({
    today,
    appMode,
    activePayments,
    customerById,
    ledgers,
    saving: ref(false),
    dialogRefs: {},
    inputRefs: {},
    resetDialogScroll: () => {},
    closeDialog: () => {},
    callAppsScript: async () => ({}),
    showToast: () => {},
    openReceiptDialog: () => {}
  })
}

describe('Payments date-range & search filtering', () => {
  it('defaults to all payments with accurate total and hasPaymentFilter=false', () => {
    const s = makeStore()
    expect(s.paymentDatePreset.value).toBe('all')
    expect(s.hasPaymentFilter.value).toBe(false)
    expect(s.enrichedPayments.value).toHaveLength(4)
    expect(s.enrichedPaymentsTotal.value).toBe(14500)
  })

  it('filters by preset ranges and combines with search query', () => {
    const s = makeStore()
    s.selectPaymentDatePreset('today')
    expect(s.enrichedPayments.value.map((p) => p.id)).toEqual(['p1'])
    expect(s.enrichedPaymentsTotal.value).toBe(5000)

    s.selectPaymentDatePreset('7d')
    expect(s.enrichedPayments.value.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(s.enrichedPaymentsTotal.value).toBe(8000)

    s.selectPaymentDatePreset('last_month')
    expect(s.enrichedPayments.value.map((p) => p.id)).toEqual(['p3'])
    expect(s.enrichedPaymentsTotal.value).toBe(4000)

    s.selectPaymentDatePreset('this_month')
    s.paymentSearchQuery.value = 'tanvir'
    expect(s.enrichedPayments.value.map((p) => p.id)).toEqual(['p2'])
    expect(s.enrichedPaymentsTotal.value).toBe(3000)
    expect(s.hasPaymentFilter.value).toBe(true)
  })

  it('handles custom inverted dates and resets cleanly', () => {
    const s = makeStore()
    s.selectPaymentDatePreset('custom')
    expect(s.paymentCustomFrom.value).toBe('2026-11-18')
    expect(s.paymentCustomTo.value).toBe('2026-12-17')
    expect(s.enrichedPayments.value.map((p) => p.id)).toEqual(['p1', 'p2', 'p3'])

    s.paymentCustomFrom.value = '2026-12-15'
    s.paymentCustomTo.value = '2026-11-01'
    s.onPaymentCustomDateInput()
    expect(s.enrichedPayments.value.map((p) => p.id)).toEqual(['p2', 'p3'])
    expect(s.enrichedPaymentsTotal.value).toBe(7000)

    s.resetPaymentDateRange()
    expect(s.paymentDatePreset.value).toBe('all')
    expect(s.enrichedPayments.value).toHaveLength(4)
  })

  it('tracks payment dialog field dirty state against baseline and clears on revert', () => {
    const today = ref('2026-12-17')
    const ledgers = computed(() => [
      {
        customer: { id: 'c1', name: 'Rafiqul Islam', product: 'Walton Fridge', totalDue: 10000 },
        suggestedAmount: 2000,
        remainingDue: 8000,
        totalPaid: 2000
      }
    ])
    const s = createPaymentsStore({
      today,
      appMode: ref('demo'),
      activePayments: ref([]),
      customerById: computed(() => ({})),
      ledgers,
      saving: ref(false),
      dialogRefs: { payment: { showModal: () => {}, open: true, close: () => {} } },
      inputRefs: {},
      resetDialogScroll: () => {},
      closeDialog: () => {},
      runLiveMutation: async (_p, commit) => { commit(); return true },
      showToast: () => {},
      openReceiptDialog: () => {}
    })

    s.openPaymentDialog('c1')
    expect(s.isPaymentFieldDirty('amount')).toBe(false)
    expect(s.isPaymentFieldDirty('paymentDate')).toBe(false)
    expect(s.isPaymentFieldDirty('note')).toBe(false)

    s.paymentForm.amount = '2500'
    s.paymentForm.note = 'Partial'
    expect(s.isPaymentFieldDirty('amount')).toBe(true)
    expect(s.isPaymentFieldDirty('note')).toBe(true)

    s.paymentForm.amount = '2000'
    s.paymentForm.note = ''
    expect(s.isPaymentFieldDirty('amount')).toBe(false)
    expect(s.isPaymentFieldDirty('note')).toBe(false)
  })
})

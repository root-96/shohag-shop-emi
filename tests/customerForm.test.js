import { describe, it, expect, vi } from 'vitest'
import { computed, nextTick, reactive, ref } from 'vue'
import { createCustomerFormStore } from '../src/composables/useCustomerForm.js'
import { encodeEmiCode } from '../src/utils/emiCode.js'

function makeCustomerFormHarness() {
  const today = ref('2026-12-23')
  const appMode = ref('demo')
  const settings = reactive({ defaultLmonthPct: 75 })
  const activeCustomers = ref([])
  const missingBuyingPriceLedgers = computed(() => [])
  const filter = ref('all')
  const saving = ref(false)
  const activeTab = ref('customers')
  const closedDialogs = []
  const toasts = []

  const store = createCustomerFormStore({
    today,
    appMode,
    settings,
    activeCustomers,
    missingBuyingPriceLedgers,
    filter,
    saving,
    activeTab,
    dialogRefs: { customer: { showModal: vi.fn(), open: true, close: vi.fn() } },
    inputRefs: {
      custName: { focus: vi.fn() },
      custProduct: { focus: vi.fn() },
      custBuyingPrice: { focus: vi.fn(), scrollIntoView: vi.fn() },
      custTotalDue: { focus: vi.fn() }
    },
    resetDialogScroll: () => {},
    closeDialog: (name) => closedDialogs.push(name),
    runLiveMutation: async (_payload, commitLocal) => {
      commitLocal()
      return true
    },
    showToast: (msg, type) => toasts.push({ msg, type })
  })

  return { store, activeCustomers, closedDialogs, toasts }
}

const sampleCode = encodeEmiCode({
  v: 1,
  mp: 30000,
  dp: 6000,
  rem: 24000,
  rate: 20,
  chg: 4800,
  tp: 34800,
  due: 28800,
  m: 4,
  lp: 75,
  typ: 7680,
  lst: 5760,
  sch: [7680, 7680, 7680, 5760]
})

describe('Customer form EMI import & schedule date behavior', () => {
  it('updates installment due dates when saleDate/firstDueDate changes after EMI import while keeping amounts', async () => {
    const { store } = makeCustomerFormHarness()
    store.openNewCustomerDialog()
    expect(store.applyEmiCode(sampleCode)).toBe(true)

    expect(store.customerForm.scheduleRows.map((r) => r.expected)).toEqual([7680, 7680, 7680, 5760])
    expect(store.customerForm.scheduleRows[0].dueDate).toBe('2027-01-23')

    store.customerForm.saleDate = '2026-10-15'
    store.onSaleDateChange()
    await nextTick()

    expect(store.customerForm.firstDueDate).toBe('2026-11-15')
    expect(store.customerForm.scheduleRows.map((r) => r.dueDate)).toEqual([
      '2026-11-15',
      '2026-12-15',
      '2027-01-15',
      '2027-02-15'
    ])
    expect(store.customerForm.scheduleRows.map((r) => r.expected)).toEqual([7680, 7680, 7680, 5760])
  })

  it('preserves manually edited cell dates and restores auto dates on reset', async () => {
    const { store } = makeCustomerFormHarness()
    store.openNewCustomerDialog()
    store.applyEmiCode(sampleCode)

    store.customerForm.scheduleRows[1].dueDate = '2027-03-05'
    store.onScheduleCellDateInput()
    await nextTick()

    store.customerForm.firstDueDate = '2026-11-10'
    await nextTick()
    expect(store.customerForm.scheduleRows[1].dueDate).toBe('2027-03-05')

    store.resetScheduleToAuto()
    await nextTick()
    expect(store.customerForm.scheduleDatesCustomized).toBe(false)
    expect(store.customerForm.scheduleRows[0].dueDate).toBe('2026-11-10')
    expect(store.customerForm.scheduleRows[1].dueDate).toBe('2026-12-10')
  })

  it('strips internal _key from saved customSchedule and unlocks planLocked if totalDue is missing', async () => {
    const { store, activeCustomers } = makeCustomerFormHarness()
    store.openNewCustomerDialog()
    store.customerForm.name = 'Missing Due Test'
    store.customerForm.product = 'Samsung A15'
    store.customerForm.totalDue = ''
    await store.saveCustomer()
    expect(store.customerForm.planLocked).toBe(false)
    expect(activeCustomers.value).toHaveLength(0)

    store.applyEmiCode(sampleCode)
    store.customerForm.name = 'Rahim'
    store.customerForm.product = 'Walton TV'
    await store.saveCustomer()

    expect(activeCustomers.value).toHaveLength(1)
    const saved = activeCustomers.value[0]
    expect(Array.isArray(saved.customSchedule)).toBe(true)
    expect(saved.customSchedule).toHaveLength(4)
    for (const row of saved.customSchedule) {
      expect(Object.keys(row).sort()).toEqual(['dueDate', 'expected'])
    }
  })

  it('tracks customer form and schedule row dirty state against baseline for new and edit dialogs', async () => {
    const { store } = makeCustomerFormHarness()
    store.openNewCustomerDialog()
    expect(store.isCustomerFieldDirty('name')).toBe(false)
    expect(store.isCustomerFieldDirty('totalDue')).toBe(false)
    expect(store.isScheduleRowFieldDirty(0, 'expected')).toBe(false)

    store.customerForm.name = 'Karim'
    expect(store.isCustomerFieldDirty('name')).toBe(true)
    store.customerForm.name = ''
    expect(store.isCustomerFieldDirty('name')).toBe(false)

    store.openEditCustomerDialog({
      id: 'c1',
      name: 'Rahim',
      phone: '01712345678',
      product: 'TV',
      address: '',
      notes: '',
      buyingPrice: 18000,
      marketPrice: 22000,
      downPayment: 2000,
      interestRate: 10,
      totalDue: 22000,
      months: 4,
      lmonthPct: 75,
      saleDate: '2026-10-01',
      firstDueDate: '2026-11-01'
    })
    expect(store.isCustomerFieldDirty('name')).toBe(false)
    expect(store.isCustomerFieldDirty('buyingPrice')).toBe(false)
    expect(store.isScheduleRowFieldDirty(0, 'expected')).toBe(false)

    store.customerForm.buyingPrice = '18500'
    expect(store.isCustomerFieldDirty('buyingPrice')).toBe(true)
    store.customerForm.buyingPrice = '18000'
    expect(store.isCustomerFieldDirty('buyingPrice')).toBe(false)

    const origExpected = store.customerForm.scheduleRows[0].expected
    store.customerForm.scheduleRows[0].expected = origExpected + 100
    expect(store.isScheduleRowFieldDirty(0, 'expected')).toBe(true)
    store.customerForm.scheduleRows[0].expected = origExpected
    expect(store.isScheduleRowFieldDirty(0, 'expected')).toBe(false)
  })
})

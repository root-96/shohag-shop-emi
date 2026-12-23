import { computed, nextTick, reactive, watch } from 'vue'
import { IS_LOCAL_HOST } from '../utils/constants.js'
import { addMonthsIso, todayIso } from '../utils/date.js'
import { decodeEmiCode, encodeEmiCode } from '../utils/emiCode.js'
import { formatTaka, generateId, parseNumInput } from '../utils/format.js'
import { buildInstallmentSchedule } from '../utils/ledger.js'

let nextScheduleRowKey = 1
function makeScheduleRow(dueDate, expected) {
  return { _key: nextScheduleRowKey++, dueDate, expected }
}

export function createCustomerFormStore({
  today,
  appMode,
  settings,
  activeCustomers,
  missingBuyingPriceLedgers,
  filter,
  saving,
  activeTab,
  dialogRefs,
  inputRefs,
  resetDialogScroll,
  closeDialog,
  runLiveMutation,
  showToast
}) {
  const customerForm = reactive({
    id: '',
    name: '',
    phone: '',
    product: '',
    address: '',
    notes: '',
    showRefFields: true,
    buyingPrice: '',
    marketPrice: '',
    downPayment: '',
    interestRate: '',
    totalDue: '',
    months: 6,
    lmonthPct: 75,
    saleDate: todayIso(),
    firstDueDate: addMonthsIso(todayIso(), 1),
    firstDueTouched: false,
    scheduleRows: [],
    showScheduleEditor: false,
    scheduleCustomized: false,
    scheduleDatesCustomized: false,
    importBoxOpen: false,
    importCodeText: '',
    importError: '',
    importSuccess: '',
    planLocked: true
  })
  const customerErrors = reactive({ name: '', product: '', totalDue: '', schedule: '' })
  const customerBaseline = reactive({
    name: '',
    phone: '',
    product: '',
    address: '',
    notes: '',
    buyingPrice: '',
    marketPrice: '',
    downPayment: '',
    interestRate: '',
    totalDue: '',
    months: 6,
    lmonthPct: 75,
    saleDate: '',
    firstDueDate: '',
    scheduleRows: []
  })

  function captureCustomerBaseline() {
    customerBaseline.name = customerForm.name
    customerBaseline.phone = customerForm.phone
    customerBaseline.product = customerForm.product
    customerBaseline.address = customerForm.address
    customerBaseline.notes = customerForm.notes
    customerBaseline.buyingPrice = customerForm.buyingPrice
    customerBaseline.marketPrice = customerForm.marketPrice
    customerBaseline.downPayment = customerForm.downPayment
    customerBaseline.interestRate = customerForm.interestRate
    customerBaseline.totalDue = customerForm.totalDue
    customerBaseline.months = customerForm.months
    customerBaseline.lmonthPct = customerForm.lmonthPct
    customerBaseline.saleDate = customerForm.saleDate
    customerBaseline.firstDueDate = customerForm.firstDueDate
    customerBaseline.scheduleRows = customerForm.scheduleRows.map((r) => ({
      dueDate: r.dueDate,
      expected: Number(r.expected) || 0
    }))
  }

  const CUSTOMER_NUMERIC_FIELDS = new Set([
    'buyingPrice',
    'marketPrice',
    'downPayment',
    'interestRate',
    'totalDue',
    'months',
    'lmonthPct'
  ])

  function isCustomerFieldDirty(field) {
    const cur = customerForm[field]
    const base = customerBaseline[field]
    if (CUSTOMER_NUMERIC_FIELDS.has(field)) {
      const curStr = cur === '' || cur === null || cur === undefined ? '' : String(cur).trim()
      const baseStr = base === '' || base === null || base === undefined ? '' : String(base).trim()
      if (!curStr && !baseStr) return false
      if (!curStr || !baseStr) return true
      return parseNumInput(curStr) !== parseNumInput(baseStr)
    }
    return String(cur ?? '').trim() !== String(base ?? '').trim()
  }

  function isScheduleRowFieldDirty(idx, field) {
    const cur = customerForm.scheduleRows[idx]
    const base = customerBaseline.scheduleRows[idx]
    if (!cur) return false
    if (!base) return true
    if (field === 'dueDate') return String(cur.dueDate || '') !== String(base.dueDate || '')
    return (Number(cur.expected) || 0) !== (Number(base.expected) || 0)
  }

  const previewTotalDue = computed(() => Math.max(0, Math.round(parseNumInput(customerForm.totalDue))))

  const previewBuyingProfit = computed(() => {
    const bpRaw = String(customerForm.buyingPrice || '').trim()
    const bp = bpRaw !== '' ? Math.max(0, Math.round(parseNumInput(bpRaw))) : 0
    if (bp <= 0) return null
    const dp = Math.max(0, Math.round(parseNumInput(customerForm.downPayment)))
    const mp = Math.max(0, Math.round(parseNumInput(customerForm.marketPrice)))
    const due = previewTotalDue.value
    const totalEmiPrice = dp + due
    const totalProfit = totalEmiPrice - bp
    const retailMargin = mp > 0 ? mp - bp : null
    const emiCharge = mp > 0 ? Math.max(0, due - Math.max(0, mp - dp)) : null
    return { buyingPrice: bp, totalEmiPrice, totalProfit, retailMargin, emiCharge }
  })

  const previewScheduleSummary = computed(() => {
    const rows = customerForm.scheduleRows
    if (Array.isArray(rows) && rows.length > 0) {
      return {
        typical: Math.max(0, Math.round(Number(rows[0].expected) || 0)),
        last: Math.max(0, Math.round(Number(rows[rows.length - 1].expected) || 0)),
        total: rows.reduce((s, r) => s + Math.max(0, Math.round(Number(r.expected) || 0)), 0)
      }
    }
    const totalDue = previewTotalDue.value
    const months = Math.max(1, Math.round(Number(customerForm.months) || 1))
    const sched = buildInstallmentSchedule({
      totalDue,
      months,
      firstDueDate: customerForm.firstDueDate || today.value,
      lmonthPct: customerForm.lmonthPct
    })
    return {
      typical: sched[0] ? sched[0].expected : 0,
      last: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
      total: totalDue
    }
  })

  function clearCustomerError(field) {
    customerErrors[field] = ''
  }

  function validateCustomerField(field) {
    if (field === 'name') {
      customerErrors.name = customerForm.name.trim() ? '' : 'Enter customer name.'
    } else if (field === 'product') {
      customerErrors.product = customerForm.product.trim() ? '' : 'Enter product or item name.'
    } else if (field === 'totalDue') {
      const val = Math.round(parseNumInput(customerForm.totalDue))
      customerErrors.totalDue = val > 0 ? '' : 'Enter a total due amount greater than 0.'
    }
  }

  function syncScheduleRowsFromParams() {
    const months = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)))
    const firstDue = customerForm.firstDueDate || today.value
    const sched = buildInstallmentSchedule({
      totalDue: previewTotalDue.value,
      months,
      firstDueDate: firstDue,
      lmonthPct: customerForm.lmonthPct
    })
    customerForm.scheduleRows = sched.map((r) => makeScheduleRow(r.dueDate, r.expected))
    customerErrors.schedule = ''
  }

  function resetScheduleToAuto() {
    customerForm.scheduleCustomized = false
    customerForm.scheduleDatesCustomized = false
    syncScheduleRowsFromParams()
  }

  function onScheduleCellAmountInput() {
    customerForm.scheduleCustomized = true
    customerErrors.schedule = ''
    const sum = customerForm.scheduleRows.reduce(
      (s, r) => s + Math.max(0, Math.round(Number(r.expected) || 0)),
      0
    )
    customerForm.totalDue = String(sum)
    clearCustomerError('totalDue')
  }

  function onScheduleCellDateInput() {
    customerForm.scheduleCustomized = true
    customerForm.scheduleDatesCustomized = true
  }

  watch(
    () => [customerForm.totalDue, customerForm.months, customerForm.lmonthPct, customerForm.firstDueDate],
    () => {
      if (!customerForm.scheduleCustomized) {
        syncScheduleRowsFromParams()
      } else {
        const targetMonths = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)))
        const firstDue = customerForm.firstDueDate || today.value
        if (customerForm.scheduleRows.length !== targetMonths) {
          const nextRows = []
          for (let i = 0; i < targetMonths; i++) {
            const prev = customerForm.scheduleRows[i]
            nextRows.push(
              makeScheduleRow(
                customerForm.scheduleDatesCustomized && prev?.dueDate
                  ? prev.dueDate
                  : addMonthsIso(firstDue, i),
                prev ? Math.max(0, Math.round(Number(prev.expected) || 0)) : 0
              )
            )
          }
          customerForm.scheduleRows = nextRows
          const sum = nextRows.reduce((s, r) => s + r.expected, 0)
          customerForm.totalDue = String(sum)
        } else if (!customerForm.scheduleDatesCustomized) {
          for (let i = 0; i < customerForm.scheduleRows.length; i++) {
            customerForm.scheduleRows[i].dueDate = addMonthsIso(firstDue, i)
          }
        }
      }
    }
  )

  function recalcFromCashPrice() {
    const market = Math.max(0, parseNumInput(customerForm.marketPrice))
    const down = Math.max(0, parseNumInput(customerForm.downPayment))
    const rate = Math.max(0, parseNumInput(customerForm.interestRate))
    const rem = Math.max(0, market - down)
    const total = Math.round(rem + rem * (rate / 100))
    customerForm.scheduleCustomized = false
    customerForm.totalDue = String(total)
    clearCustomerError('totalDue')
    syncScheduleRowsFromParams()
  }

  function applyEmiCode(rawText) {
    const decoded = decodeEmiCode(rawText)
    if (!decoded) {
      customerForm.importSuccess = ''
      customerForm.importError = 'Invalid EMI code. Copy the full EMI1:... code from the Calculator app.'
      return false
    }
    customerForm.importError = ''
    customerForm.importBoxOpen = false
    customerForm.importCodeText = ''

    customerForm.marketPrice = decoded.marketPrice !== '' ? String(decoded.marketPrice) : ''
    customerForm.downPayment = decoded.downPayment !== '' ? String(decoded.downPayment) : ''
    customerForm.interestRate = decoded.interestRate !== '' ? String(decoded.interestRate) : ''
    customerForm.showRefFields = true

    customerForm.months = decoded.months
    customerForm.lmonthPct = decoded.lmonthPct
    customerForm.scheduleCustomized = true
    customerForm.scheduleDatesCustomized = false
    customerForm.totalDue = String(decoded.totalDue)

    const firstDue = customerForm.firstDueDate || addMonthsIso(customerForm.saleDate || today.value, 1)
    if (decoded.scheduleAmounts) {
      customerForm.scheduleRows = decoded.scheduleAmounts.map((amt, idx) =>
        makeScheduleRow(addMonthsIso(firstDue, idx), amt)
      )
    } else {
      const sched = buildInstallmentSchedule({
        totalDue: decoded.totalDue,
        months: decoded.months,
        firstDueDate: firstDue,
        typicalEmi: decoded.typicalEmi,
        lastEmi: decoded.lastEmi,
        lmonthPct: decoded.lmonthPct
      })
      customerForm.scheduleRows = sched.map((r) => makeScheduleRow(r.dueDate, r.expected))
    }
    customerForm.showScheduleEditor = true
    customerForm.planLocked = true
    clearCustomerError('totalDue')
    customerErrors.schedule = ''
    customerForm.importSuccess = `Imported ৳ ${formatTaka(decoded.totalDue)} (${decoded.months} months${
      decoded.interestRate !== '' ? ` · ${decoded.interestRate}% rate` : ''
    }) from EMI code.`
    return true
  }

  function testImportCode() {
    const sampleCode = encodeEmiCode({
      v: 1,
      mp: 50000,
      dp: 10000,
      rem: 40000,
      rate: 19,
      chg: 7600,
      tp: 57600,
      due: 47600,
      m: 6,
      lp: 75,
      typ: 8278,
      lst: 6210,
      sch: [8278, 8278, 8278, 8278, 8278, 6210]
    })
    applyEmiCode(sampleCode)
  }

  async function grabClipboardCode() {
    customerForm.importError = ''
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      customerForm.importBoxOpen = true
      return
    }
    try {
      const text = await navigator.clipboard.readText()
      if (!applyEmiCode(text)) {
        customerForm.importBoxOpen = true
        customerForm.importCodeText = String(text || '').trim()
      }
    } catch {
      customerForm.importBoxOpen = true
      customerForm.importError = 'Clipboard access blocked — paste the code below and tap Apply.'
    }
  }

  function applyManualImportCode() {
    applyEmiCode(customerForm.importCodeText)
  }

  function onSaleDateChange() {
    if (!customerForm.firstDueTouched && customerForm.saleDate) {
      customerForm.firstDueDate = addMonthsIso(customerForm.saleDate, 1)
    }
  }

  function openNewCustomerDialog() {
    const t = today.value
    Object.assign(customerForm, {
      id: '',
      name: '',
      phone: '',
      product: '',
      address: '',
      notes: '',
      showRefFields: true,
      buyingPrice: '',
      marketPrice: '',
      downPayment: '',
      interestRate: '',
      totalDue: '',
      months: 6,
      lmonthPct: settings.defaultLmonthPct ?? 75,
      saleDate: t,
      firstDueDate: addMonthsIso(t, 1),
      firstDueTouched: false,
      scheduleRows: [],
      showScheduleEditor: false,
      scheduleCustomized: false,
      scheduleDatesCustomized: false,
      importBoxOpen: false,
      importCodeText: '',
      importError: '',
      importSuccess: '',
      planLocked: true
    })
    syncScheduleRowsFromParams()
    captureCustomerBaseline()
    customerErrors.name = ''
    customerErrors.product = ''
    customerErrors.totalDue = ''
    customerErrors.schedule = ''
    dialogRefs.customer?.showModal()
    resetDialogScroll(dialogRefs.customer)
    nextTick(() => inputRefs.custName?.focus())
  }

  function openEditCustomerDialog(c, focusBuyingPrice = false) {
    closeDialog('detail')
    const hasCustom = Array.isArray(c.customSchedule) && c.customSchedule.length > 0
    const builtSched = buildInstallmentSchedule({
      totalDue: c.totalDue,
      months: c.months,
      firstDueDate: c.firstDueDate || today.value,
      typicalEmi: c.typicalEmi,
      lastEmi: c.lastEmi,
      lmonthPct: c.lmonthPct,
      customSchedule: c.customSchedule
    })
    const defaultSched = buildInstallmentSchedule({
      totalDue: c.totalDue,
      months: c.months,
      firstDueDate: c.firstDueDate || today.value,
      lmonthPct: c.lmonthPct
    })
    const datesDifferFromDefault = builtSched.some(
      (r, idx) => !defaultSched[idx] || r.dueDate !== defaultSched[idx].dueDate
    )
    const differsFromDefault =
      hasCustom ||
      builtSched.some(
        (r, idx) =>
          !defaultSched[idx] ||
          r.expected !== defaultSched[idx].expected ||
          r.dueDate !== defaultSched[idx].dueDate
      )

    Object.assign(customerForm, {
      id: c.id,
      name: c.name,
      phone: c.phone,
      product: c.product,
      address: c.address,
      notes: c.notes,
      showRefFields: true,
      buyingPrice:
        c.buyingPrice !== '' && c.buyingPrice !== undefined && c.buyingPrice !== null
          ? String(c.buyingPrice)
          : '',
      marketPrice:
        c.marketPrice !== '' && c.marketPrice !== undefined && c.marketPrice !== null
          ? String(c.marketPrice)
          : '',
      downPayment:
        c.downPayment !== '' && c.downPayment !== undefined && c.downPayment !== null
          ? String(c.downPayment)
          : '',
      interestRate:
        c.interestRate !== '' && c.interestRate !== undefined && c.interestRate !== null
          ? String(c.interestRate)
          : '',
      totalDue: String(c.totalDue),
      months: c.months,
      lmonthPct: c.lmonthPct,
      saleDate: c.saleDate || today.value,
      firstDueDate: c.firstDueDate || addMonthsIso(today.value, 1),
      firstDueTouched: true,
      scheduleRows: builtSched.map((r) => makeScheduleRow(r.dueDate, r.expected)),
      showScheduleEditor: differsFromDefault,
      scheduleCustomized: differsFromDefault,
      scheduleDatesCustomized: datesDifferFromDefault,
      importBoxOpen: false,
      importCodeText: '',
      importError: '',
      importSuccess: '',
      planLocked: true
    })
    captureCustomerBaseline()
    customerErrors.name = ''
    customerErrors.product = ''
    customerErrors.totalDue = ''
    customerErrors.schedule = ''
    dialogRefs.customer?.showModal()
    resetDialogScroll(dialogRefs.customer)
    nextTick(() => {
      if (focusBuyingPrice && inputRefs.custBuyingPrice) {
        inputRefs.custBuyingPrice.scrollIntoView({ block: 'center', behavior: 'smooth' })
        inputRefs.custBuyingPrice.focus()
      } else {
        inputRefs.custName?.focus()
      }
    })
  }

  function openEditCustomerById(customerId, focusBuyingPrice = false) {
    const target = activeCustomers.value.find((c) => c.id === customerId)
    if (target) openEditCustomerDialog(target, focusBuyingPrice)
  }

  function openNextMissingBuyingPrice() {
    if (missingBuyingPriceLedgers.value.length > 0) {
      openEditCustomerDialog(missingBuyingPriceLedgers.value[0].customer, true)
    }
  }

  async function saveCustomer() {
    validateCustomerField('name')
    validateCustomerField('product')
    validateCustomerField('totalDue')
    customerErrors.schedule = ''

    if (customerErrors.name) {
      inputRefs.custName?.focus()
      return
    }
    if (customerErrors.product) {
      inputRefs.custProduct?.focus()
      return
    }
    if (customerErrors.totalDue) {
      customerForm.planLocked = false
      nextTick(() => inputRefs.custTotalDue?.focus())
      return
    }

    const nowIso = new Date().toISOString()
    const list = activeCustomers.value
    const existing = customerForm.id ? list.find((c) => c.id === customerForm.id) : null
    const months = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 6)))
    const lmonthPct = Math.min(100, Math.max(0, Number(customerForm.lmonthPct ?? 75)))

    const cleanRows = customerForm.scheduleRows.map((r, idx) => ({
      dueDate: r.dueDate || addMonthsIso(customerForm.firstDueDate || today.value, idx),
      expected: Math.max(0, Math.round(Number(r.expected) || 0))
    }))
    const totalDue =
      customerForm.scheduleCustomized && cleanRows.length > 0
        ? cleanRows.reduce((s, r) => s + r.expected, 0)
        : Math.round(parseNumInput(customerForm.totalDue))

    if (totalDue <= 0) {
      customerErrors.totalDue = 'Enter a total due amount greater than 0.'
      customerForm.planLocked = false
      nextTick(() => inputRefs.custTotalDue?.focus())
      return
    }

    const sched =
      customerForm.scheduleCustomized && cleanRows.length === months
        ? cleanRows
        : buildInstallmentSchedule({
            totalDue,
            months,
            firstDueDate: customerForm.firstDueDate || today.value,
            lmonthPct
          })

    const bpRaw = String(customerForm.buyingPrice || '').trim()
    const mpRaw = String(customerForm.marketPrice || '').trim()
    const dpRaw = String(customerForm.downPayment || '').trim()
    const rateRaw = String(customerForm.interestRate || '').trim()

    const record = {
      id: existing ? existing.id : generateId(appMode.value === 'demo' ? 'demo_cust' : 'cust'),
      name: customerForm.name.trim(),
      phone: customerForm.phone.trim(),
      product: customerForm.product.trim(),
      address: customerForm.address.trim(),
      notes: customerForm.notes.trim(),
      buyingPrice: bpRaw !== '' ? Math.max(0, Math.round(parseNumInput(bpRaw))) : '',
      marketPrice: mpRaw !== '' ? Math.max(0, Math.round(parseNumInput(mpRaw))) : '',
      downPayment: dpRaw !== '' ? Math.max(0, Math.round(parseNumInput(dpRaw))) : '',
      interestRate: rateRaw !== '' ? Math.max(0, parseNumInput(rateRaw)) : '',
      totalDue,
      months,
      typicalEmi: sched[0] ? sched[0].expected : 0,
      lastEmi: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
      lmonthPct,
      customSchedule: customerForm.scheduleCustomized ? cleanRows : null,
      saleDate: customerForm.saleDate || today.value,
      firstDueDate: customerForm.firstDueDate || addMonthsIso(today.value, 1),
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso
    }

    const commitLocal = () => {
      if (existing) {
        const idx = list.findIndex((c) => c.id === existing.id)
        list.splice(idx, 1, record)
        showToast('Customer updated', 'success')
      } else {
        list.unshift(record)
        showToast('Customer added', 'success')
      }
      closeDialog('customer')
      if (filter.value === 'missing_buying' && missingBuyingPriceLedgers.value.length === 0) {
        filter.value = 'all'
      }
    }

    await runLiveMutation({ action: 'upsertCustomer', customer: record }, commitLocal, 'Could not save to Google Sheet')
  }

  function checkUrlHashImport() {
    const h = String(window.location.hash || '')
    if (!h.startsWith('#emi=')) return
    const rawCode = decodeURIComponent(h.slice(5))
    try {
      history.replaceState(null, '', window.location.pathname + window.location.search)
    } catch {}
    activeTab.value = 'customers'
    openNewCustomerDialog()
    applyEmiCode(rawCode)
  }

  function hasUnsavedCustomerChanges() {
    const fields = [
      'name',
      'phone',
      'product',
      'address',
      'notes',
      'buyingPrice',
      'marketPrice',
      'downPayment',
      'interestRate',
      'totalDue',
      'months',
      'lmonthPct',
      'saleDate',
      'firstDueDate'
    ]
    if (fields.some((f) => isCustomerFieldDirty(f))) return true
    if (customerForm.scheduleRows.length !== customerBaseline.scheduleRows.length) return true
    return customerForm.scheduleRows.some(
      (_r, idx) => isScheduleRowFieldDirty(idx, 'dueDate') || isScheduleRowFieldDirty(idx, 'expected')
    )
  }

  return {
    customerForm,
    customerErrors,
    isCustomerFieldDirty,
    isScheduleRowFieldDirty,
    hasUnsavedCustomerChanges,
    previewTotalDue,
    previewBuyingProfit,
    previewScheduleSummary,
    syncScheduleRowsFromParams,
    resetScheduleToAuto,
    onScheduleCellAmountInput,
    onScheduleCellDateInput,
    recalcFromCashPrice,
    applyEmiCode,
    testImportCode,
    grabClipboardCode,
    applyManualImportCode,
    onSaleDateChange,
    validateCustomerField,
    clearCustomerError,
    openNewCustomerDialog,
    openEditCustomerDialog,
    openEditCustomerById,
    openNextMissingBuyingPrice,
    saveCustomer,
    checkUrlHashImport
  }
}

import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  APP_RELEASE_DATE,
  APP_VERSION,
  DEFAULT_SHEET_URL,
  IS_LOCAL_HOST,
  STATS_DATE_PRESETS,
  STATS_SUB_TABS,
  STORAGE_KEYS,
  TABS
} from '../utils/constants.js'
import { addDaysIso, addMonthsIso, formatShortDate, todayIso } from '../utils/date.js'
import { decodeEmiCode, encodeEmiCode } from '../utils/emiCode.js'
import {
  formatCompactTaka,
  formatTaka,
  generateId,
  getCustomerTotalEmiPrice,
  normalizeBdPhone,
  parseNumInput
} from '../utils/format.js'
import {
  buildInstallmentSchedule,
  computeCustomerLedger,
  computeDashboardMetrics,
  matchesCustomerFilter,
  statusBadgeClass,
  statusBadgeText
} from '../utils/ledger.js'
import { computeBusinessStats, resolveStatsDateRange } from '../utils/stats.js'
import {
  buildReceiptFilename,
  formatReceiptText,
  getReceiptStrings
} from '../utils/receipt.js'
import {
  canvasToBlob,
  renderReceiptToCanvas,
  triggerBlobDownload
} from '../utils/receiptCanvas.js'
import { createDemoDataset } from '../utils/demo.js'
import { safeReadJson, safeReadStr, safeWriteJson, safeWriteStr } from '../utils/storage.js'

let storeInstance = null

export function useAppStore() {
  if (storeInstance) return storeInstance

  const today = ref(todayIso())
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)

  const savedSettings = safeReadJson(STORAGE_KEYS.SETTINGS, {})
  const settings = reactive({
    shopName: 'Shohag Shop',
    defaultLmonthPct: 75,
    sheetUrl: DEFAULT_SHEET_URL,
    sheetPin: '',
    sheetDisconnected: false,
    ...savedSettings
  })
  if (!settings.sheetDisconnected && !String(settings.sheetUrl || '').trim()) {
    settings.sheetUrl = DEFAULT_SHEET_URL
  }

  const initialMode = (() => {
    if (!IS_LOCAL_HOST) return 'live'
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.MODE)
      if (stored === 'demo' || stored === 'live') return stored
    } catch {}
    return settings.sheetUrl ? 'live' : 'demo'
  })()
  const appMode = ref(initialMode)

  // Scrub cached live data so live records always come from Google Sheets
  try {
    localStorage.removeItem(STORAGE_KEYS.LIVE_CUSTOMERS)
    localStorage.removeItem(STORAGE_KEYS.LIVE_PAYMENTS)
    localStorage.removeItem(STORAGE_KEYS.LIVE_QUEUE)
    localStorage.removeItem('shohag_due_customers_v1')
    localStorage.removeItem('shohag_due_payments_v1')
    if (!IS_LOCAL_HOST) {
      localStorage.removeItem(STORAGE_KEYS.DEMO_CUSTOMERS)
      localStorage.removeItem(STORAGE_KEYS.DEMO_PAYMENTS)
    }
  } catch {}

  // Demo data scoped to local dev hosts only
  const demoCustomers = ref([])
  const demoPayments = ref([])
  if (IS_LOCAL_HOST) {
    const savedDemoCust = safeReadJson(STORAGE_KEYS.DEMO_CUSTOMERS, null)
    const savedDemoPay = safeReadJson(STORAGE_KEYS.DEMO_PAYMENTS, null)
    if (!Array.isArray(savedDemoCust) || savedDemoCust.length === 0) {
      const seed = createDemoDataset(today.value)
      demoCustomers.value = seed.customers
      demoPayments.value = seed.payments
      safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, seed.customers)
      safeWriteJson(STORAGE_KEYS.DEMO_PAYMENTS, seed.payments)
    } else {
      demoCustomers.value = savedDemoCust
      demoPayments.value = Array.isArray(savedDemoPay) ? savedDemoPay : []
      const demoRefMap = {}
      createDemoDataset(today.value).customers.forEach((dc) => {
        demoRefMap[dc.id] = dc
      })
      let demoUpdated = false
      demoCustomers.value.forEach((c) => {
        const refCust = demoRefMap[c.id]
        if (!refCust) return
        ;['buyingPrice', 'marketPrice', 'downPayment', 'interestRate'].forEach((field) => {
          if (
            (c[field] === undefined || c[field] === null || c[field] === '') &&
            refCust[field] !== undefined &&
            refCust[field] !== ''
          ) {
            c[field] = refCust[field]
            demoUpdated = true
          }
        })
      })
      if (demoUpdated) {
        safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, demoCustomers.value)
      }
    }
    watch(demoCustomers, (val) => safeWriteJson(STORAGE_KEYS.DEMO_CUSTOMERS, val), { deep: true })
    watch(demoPayments, (val) => safeWriteJson(STORAGE_KEYS.DEMO_PAYMENTS, val), { deep: true })
  }

  // Live data stays strictly in memory
  const liveCustomers = ref([])
  const livePayments = ref([])
  watch(appMode, (val) => {
    try {
      localStorage.setItem(STORAGE_KEYS.MODE, val)
    } catch {}
  })

  const activeCustomers = computed({
    get: () => (appMode.value === 'demo' ? demoCustomers.value : liveCustomers.value),
    set: (val) => {
      if (appMode.value === 'demo') demoCustomers.value = val
      else liveCustomers.value = val
    }
  })

  const activePayments = computed({
    get: () => (appMode.value === 'demo' ? demoPayments.value : livePayments.value),
    set: (val) => {
      if (appMode.value === 'demo') demoPayments.value = val
      else livePayments.value = val
    }
  })

  const modeLabel = computed(() => (appMode.value === 'demo' ? 'Test Data' : 'Live Sync'))
  const modeDotClass = computed(() => {
    if (appMode.value === 'demo') return 'mode-dot-demo'
    if (syncState.lastError) return 'mode-dot-live-err'
    if (!settings.sheetUrl) return 'mode-dot-live-pending'
    return 'mode-dot-live-ok'
  })

  // Mobile table/card toggle
  const mobileTableView = ref(
    (() => {
      try {
        return localStorage.getItem(STORAGE_KEYS.MOBILE_VIEW) === 'table' ? 'table' : 'cards'
      } catch {
        return 'cards'
      }
    })()
  )
  function toggleMobileTableView() {
    mobileTableView.value = mobileTableView.value === 'cards' ? 'table' : 'cards'
    try {
      localStorage.setItem(STORAGE_KEYS.MOBILE_VIEW, mobileTableView.value)
    } catch {}
  }

  // Tabs & Filters
  const activeTab = ref('customers')
  function onTabKeydown(e, idx) {
    let nextIdx = idx
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = TABS.length - 1
    else return
    e.preventDefault()
    activeTab.value = TABS[nextIdx].id
    nextTick(() => {
      const btn = document.getElementById(`tab-${TABS[nextIdx].id}`)
      if (btn) btn.focus()
    })
  }

  const searchQuery = ref('')
  const filter = ref('all')
  const sortBy = ref('priority')
  const paymentSearchQuery = ref('')

  // Sync State
  const syncState = reactive({
    syncing: false,
    lastSyncedAt: '',
    lastError: ''
  })

  const canInstall = ref(Boolean(typeof window !== 'undefined' && window.__deferredInstallPrompt))

  // Toast
  const toastElRef = ref(null)
  const toast = reactive({
    visible: false,
    message: '',
    type: 'success',
    receiptCustomerId: null,
    receiptPayment: null
  })
  let toastTimer = null

  function showToast(msg, type = 'success', receiptCustomerId = null, receiptPayment = null) {
    if (toastTimer) clearTimeout(toastTimer)
    toast.message = msg
    toast.type = type
    toast.receiptCustomerId = receiptCustomerId
    toast.receiptPayment = receiptPayment
    toast.visible = true
    const el = toastElRef.value
    if (el && typeof el.showPopover === 'function') {
      try {
        if (!el.matches(':popover-open')) el.showPopover()
      } catch {}
    }
    toastTimer = setTimeout(() => {
      toast.visible = false
      if (el && typeof el.hidePopover === 'function') {
        try {
          if (el.matches(':popover-open')) el.hidePopover()
        } catch {}
      }
    }, 3400)
  }

  function openToastReceipt() {
    if (!toast.receiptCustomerId) return
    const cid = toast.receiptCustomerId
    const pay = toast.receiptPayment
    toast.visible = false
    const el = toastElRef.value
    if (el && typeof el.hidePopover === 'function') {
      try {
        if (el.matches(':popover-open')) el.hidePopover()
      } catch {}
    }
    openReceiptDialog(cid, pay, pay ? 'payment' : 'ledger')
  }

  // Theme (Light / Dark / System)
  const darkMql =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null
  const systemTheme = ref(darkMql?.matches ? 'dark' : 'light')
  const themeMode = ref(
    (() => {
      try {
        const s = localStorage.getItem(STORAGE_KEYS.THEME)
        return s === 'light' || s === 'dark' ? s : 'system'
      } catch {
        return 'system'
      }
    })()
  )
  const resolvedTheme = computed(() =>
    themeMode.value === 'light' || themeMode.value === 'dark' ? themeMode.value : systemTheme.value
  )

  function applyThemeToDom(mode) {
    const scheme = mode === 'light' || mode === 'dark' ? mode : 'light dark'
    const meta = document.querySelector('meta[name="color-scheme"]')
    if (meta) meta.content = scheme
    const isDark = mode === 'dark' ? true : mode === 'light' ? false : systemTheme.value === 'dark'
    document.documentElement.setAttribute('data-bs-theme', isDark ? 'dark' : 'light')
  }

  function applyThemeChoice(mode) {
    themeMode.value = mode
    try {
      if (mode === 'light' || mode === 'dark') localStorage.setItem(STORAGE_KEYS.THEME, mode)
      else localStorage.removeItem(STORAGE_KEYS.THEME)
    } catch {}
    applyThemeToDom(mode)
  }

  function toggleTheme() {
    const target = resolvedTheme.value === 'dark' ? 'light' : 'dark'
    applyThemeChoice(target === systemTheme.value ? 'system' : target)
  }

  // Language (EN / BN)
  const lang = ref(
    (() => {
      try {
        return localStorage.getItem(STORAGE_KEYS.LANG) === 'bn' ? 'bn' : 'en'
      } catch {
        return 'en'
      }
    })()
  )
  const langOptions = [
    { value: 'en', label: 'English' },
    { value: 'bn', label: 'বাংলা' }
  ]
  const receiptStrings = computed(() => getReceiptStrings(lang.value))
  function setLang(code) {
    lang.value = code === 'bn' ? 'bn' : 'en'
    try {
      localStorage.setItem(STORAGE_KEYS.LANG, lang.value)
    } catch {}
  }

  // Dialog refs registry
  const dialogRefs = reactive({
    sync: null,
    customer: null,
    payment: null,
    detail: null,
    receipt: null,
    install: null
  })
  const inputRefs = reactive({
    custName: null,
    custProduct: null,
    custBuyingPrice: null,
    custTotalDue: null,
    payAmount: null
  })

  function resetDialogScroll(dlg) {
    if (!dlg) return
    nextTick(() => {
      const body = dlg.querySelector('.dialog-body')
      if (body) body.scrollTop = 0
    })
  }

  function closeDialog(name) {
    const el = dialogRefs[name]
    if (el && el.open) el.close()
  }

  // PIN Security (hidden admin PIN logic preserved without mentioning it in UI)
  const pinVerifiedDate = ref(safeReadStr(STORAGE_KEYS.PIN_VERIFIED_DATE))
  const pinExpiresOn = ref(safeReadStr(STORAGE_KEYS.PIN_EXPIRES_ON))
  const pinTier = ref(safeReadStr(STORAGE_KEYS.PIN_TIER))
  const verifiedPin = ref(safeReadStr(STORAGE_KEYS.VERIFIED_PIN))
  if (!pinExpiresOn.value && pinVerifiedDate.value === today.value && verifiedPin.value) {
    pinExpiresOn.value = pinVerifiedDate.value
    pinTier.value = 'daily'
    safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, pinExpiresOn.value)
    safeWriteStr(STORAGE_KEYS.PIN_TIER, 'daily')
  }

  const pinInput = ref('')
  const pinError = ref('')
  const pinChecking = ref(false)
  const showLoginPin = ref(false)
  const newAppPin = ref('')
  const pinSaving = ref(false)
  const saving = ref(false)
  const loadingLive = ref(false)

  const isUnlocked = computed(
    () => Boolean(verifiedPin.value) && Boolean(pinExpiresOn.value) && today.value <= pinExpiresOn.value
  )
  const pinStatusText = computed(() => (isUnlocked.value ? 'Unlocked' : 'Locked'))

  // Form states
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
    importBoxOpen: false,
    importCodeText: '',
    importError: '',
    importSuccess: '',
    planLocked: true
  })
  const customerErrors = reactive({ name: '', product: '', totalDue: '', schedule: '' })

  const paymentTargetId = ref('')
  const paymentForm = reactive({
    id: '',
    originalAmount: 0,
    createdAt: '',
    amount: '',
    paymentDate: todayIso(),
    method: 'Cash',
    note: '',
    openReceipt: false
  })
  const paymentError = ref('')

  const detailCustomerId = ref('')
  const detailTab = ref('schedule')
  const confirmDeleteCustomerId = ref(null)
  const confirmDeletePaymentId = ref(null)

  const receiptState = reactive({
    customerId: '',
    payment: null,
    mode: 'ledger'
  })
  const receiptExporting = ref(false)

  const settingsDraft = reactive({
    shopName: settings.shopName,
    defaultLmonthPct: settings.defaultLmonthPct,
    sheetUrl: settings.sheetUrl,
    sheetPin: settings.sheetPin
  })
  const showPin = ref(false)

  // Computed Ledgers & Metrics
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

  // Stats State
  const statsRangePreset = ref('all')
  const statsCustomFrom = ref('')
  const statsCustomTo = ref('')
  const statsSubTab = ref('overview')

  function selectStatsPreset(presetId) {
    statsRangePreset.value = presetId
    if (presetId === 'custom') {
      if (!statsCustomFrom.value && !statsCustomTo.value) {
        statsCustomFrom.value = addDaysIso(today.value, -29)
        statsCustomTo.value = today.value
      }
    } else {
      const resolved = resolveStatsDateRange(presetId, '', '', today.value)
      statsCustomFrom.value = resolved.from
      statsCustomTo.value = resolved.to
    }
  }
  function onStatsCustomDateInput() {
    statsRangePreset.value = 'custom'
  }
  function resetStatsDateRange() {
    selectStatsPreset('all')
  }

  const businessStats = computed(() =>
    computeBusinessStats(ledgers.value, activePayments.value, today.value, {
      preset: statsRangePreset.value,
      from: statsCustomFrom.value,
      to: statsCustomTo.value
    })
  )

  function jumpToStatusFilter(filterKey) {
    filter.value = filterKey || 'all'
    activeTab.value = 'customers'
  }

  function jumpToOverdue() {
    filter.value = metrics.value.overdueCount > 0 ? 'overdue' : 'all'
    activeTab.value = 'customers'
  }

  // Customer filters & sorting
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

  const enrichedPayments = computed(() => {
    const q = paymentSearchQuery.value.trim().toLowerCase()
    return activePayments.value
      .map((p) => {
        const cust = customerById.value[p.customerId]
        return {
          id: p.id,
          customerId: p.customerId,
          amount: p.amount,
          paymentDate: p.paymentDate,
          method: p.method || 'Cash',
          note: p.note || '',
          createdAt: p.createdAt || '',
          customerName: cust ? cust.name : 'Deleted customer',
          product: cust ? cust.product : ''
        }
      })
      .filter((row) => {
        if (!q) return true
        return (
          String(row.customerName).toLowerCase().includes(q) ||
          String(row.product).toLowerCase().includes(q) ||
          String(row.note).toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        if (a.paymentDate !== b.paymentDate) return a.paymentDate > b.paymentDate ? -1 : 1
        return String(a.createdAt) > String(b.createdAt) ? -1 : 1
      })
  })

  // Form & Dialog Computeds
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

  const missingBuyingPriceLedgers = computed(() =>
    ledgers.value.filter((l) => !(Number(l.customer?.buyingPrice) > 0))
  )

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

  const paymentTargetLedger = computed(
    () => ledgers.value.find((l) => l.customer.id === paymentTargetId.value) || null
  )

  const previewRemainingAfterPayment = computed(() => {
    if (!paymentTargetLedger.value) return 0
    const amt = Math.max(0, Math.round(parseNumInput(paymentForm.amount)))
    const basePaid = paymentTargetLedger.value.totalPaid - (paymentForm.id ? paymentForm.originalAmount : 0)
    return Math.max(0, paymentTargetLedger.value.customer.totalDue - (basePaid + amt))
  })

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

  const receiptLedger = computed(
    () => ledgers.value.find((l) => l.customer.id === receiptState.customerId) || null
  )

  const whatsAppReceiptUrl = computed(() => {
    if (!receiptLedger.value) return '#'
    const pInfo = normalizeBdPhone(receiptLedger.value.customer.phone)
    if (!pInfo) return '#'
    const text = formatReceiptText({
      shopName: settings.shopName,
      customer: receiptLedger.value.customer,
      ledger: receiptLedger.value,
      payment: receiptState.payment,
      mode: receiptState.mode,
      lang: lang.value,
      today: today.value
    })
    return `https://wa.me/${pInfo.wa}?text=${encodeURIComponent(text)}`
  })

  function whatsAppReminderUrl(item) {
    const pInfo = normalizeBdPhone(item.customer.phone)
    if (!pInfo) return '#'
    const text = formatReceiptText({
      shopName: settings.shopName,
      customer: item.customer,
      ledger: item,
      mode: 'reminder',
      lang: lang.value
    })
    return `https://wa.me/${pInfo.wa}?text=${encodeURIComponent(text)}`
  }

  function phoneInfo(raw) {
    return normalizeBdPhone(raw)
  }

  // Schedule & Customer Form Actions
  function syncScheduleRowsFromParams() {
    const months = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)))
    const firstDue = customerForm.firstDueDate || today.value
    const sched = buildInstallmentSchedule({
      totalDue: previewTotalDue.value,
      months,
      firstDueDate: firstDue,
      lmonthPct: customerForm.lmonthPct
    })
    customerForm.scheduleRows = sched.map((r) => ({ dueDate: r.dueDate, expected: r.expected }))
    customerErrors.schedule = ''
  }

  function resetScheduleToAuto() {
    customerForm.scheduleCustomized = false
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
  }

  watch(
    () => [customerForm.totalDue, customerForm.months, customerForm.lmonthPct, customerForm.firstDueDate],
    () => {
      if (!customerForm.scheduleCustomized) {
        syncScheduleRowsFromParams()
      } else {
        const targetMonths = Math.max(1, Math.min(24, Math.round(Number(customerForm.months) || 1)))
        if (customerForm.scheduleRows.length !== targetMonths) {
          const firstDue = customerForm.firstDueDate || today.value
          const nextRows = []
          for (let i = 0; i < targetMonths; i++) {
            const prev = customerForm.scheduleRows[i]
            nextRows.push({
              dueDate: prev?.dueDate ? prev.dueDate : addMonthsIso(firstDue, i),
              expected: prev ? Math.max(0, Math.round(Number(prev.expected) || 0)) : 0
            })
          }
          customerForm.scheduleRows = nextRows
          const sum = nextRows.reduce((s, r) => s + r.expected, 0)
          customerForm.totalDue = String(sum)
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
    customerForm.totalDue = String(decoded.totalDue)

    const firstDue = customerForm.firstDueDate || addMonthsIso(customerForm.saleDate || today.value, 1)
    if (decoded.scheduleAmounts) {
      customerForm.scheduleRows = decoded.scheduleAmounts.map((amt, idx) => ({
        dueDate: addMonthsIso(firstDue, idx),
        expected: amt
      }))
    } else {
      const sched = buildInstallmentSchedule({
        totalDue: decoded.totalDue,
        months: decoded.months,
        firstDueDate: firstDue,
        typicalEmi: decoded.typicalEmi,
        lastEmi: decoded.lastEmi,
        lmonthPct: decoded.lmonthPct
      })
      customerForm.scheduleRows = sched.map((r) => ({ dueDate: r.dueDate, expected: r.expected }))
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

  function clearCustomerError(field) {
    customerErrors[field] = ''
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
      importBoxOpen: false,
      importCodeText: '',
      importError: '',
      importSuccess: '',
      planLocked: true
    })
    syncScheduleRowsFromParams()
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
      scheduleRows: builtSched.map((r) => ({ dueDate: r.dueDate, expected: r.expected })),
      showScheduleEditor: differsFromDefault,
      scheduleCustomized: differsFromDefault,
      importBoxOpen: false,
      importCodeText: '',
      importError: '',
      importSuccess: '',
      planLocked: true
    })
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

    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (saving.value) return
      saving.value = true
      try {
        await callAppsScript({ action: 'upsertCustomer', customer: record })
        commitLocal()
      } catch (err) {
        showToast(`Could not save to Google Sheet: ${err?.message || err}`, 'error')
      } finally {
        saving.value = false
      }
      return
    }
    commitLocal()
  }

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

  // Payment Actions
  function openPaymentDialog(customerId) {
    const ledger = ledgers.value.find((l) => l.customer.id === customerId)
    if (!ledger) return
    paymentTargetId.value = customerId
    paymentForm.id = ''
    paymentForm.originalAmount = 0
    paymentForm.createdAt = ''
    paymentForm.amount =
      ledger.suggestedAmount > 0 ? String(ledger.suggestedAmount) : String(ledger.remainingDue)
    paymentForm.paymentDate = today.value
    paymentForm.method = 'Cash'
    paymentForm.note = ''
    paymentForm.openReceipt = false
    paymentError.value = ''
    dialogRefs.payment?.showModal()
    resetDialogScroll(dialogRefs.payment)
    nextTick(() => inputRefs.payAmount?.focus())
  }

  function openEditPaymentDialog(payment, fromDetail = false) {
    if (!payment?.id) return
    if (fromDetail) closeDialog('detail')
    paymentTargetId.value = payment.customerId
    paymentForm.id = payment.id
    paymentForm.originalAmount = Math.max(0, Math.round(Number(payment.amount) || 0))
    paymentForm.createdAt = payment.createdAt || new Date().toISOString()
    paymentForm.amount = String(paymentForm.originalAmount)
    paymentForm.paymentDate = payment.paymentDate || today.value
    paymentForm.method = payment.method || 'Cash'
    paymentForm.note = payment.note || ''
    paymentForm.openReceipt = false
    paymentError.value = ''
    dialogRefs.payment?.showModal()
    resetDialogScroll(dialogRefs.payment)
    nextTick(() => inputRefs.payAmount?.focus())
  }

  function openPaymentFromDetail(customerId) {
    closeDialog('detail')
    openPaymentDialog(customerId)
  }

  async function savePayment() {
    const amt = Math.round(parseNumInput(paymentForm.amount))
    if (amt <= 0) {
      paymentError.value = 'Enter an amount greater than 0.'
      inputRefs.payAmount?.focus()
      return
    }
    const isEdit = Boolean(paymentForm.id)
    const record = {
      id: isEdit ? paymentForm.id : generateId(appMode.value === 'demo' ? 'demo_pay' : 'pay'),
      customerId: paymentTargetId.value,
      amount: amt,
      paymentDate: paymentForm.paymentDate || today.value,
      method: paymentForm.method || 'Cash',
      note: paymentForm.note.trim(),
      createdAt: isEdit ? paymentForm.createdAt || new Date().toISOString() : new Date().toISOString()
    }
    const openRcpt = paymentForm.openReceipt

    const commitLocalPayment = () => {
      if (isEdit) {
        const idx = activePayments.value.findIndex((p) => p.id === record.id)
        if (idx >= 0) activePayments.value.splice(idx, 1, record)
        else activePayments.value.push(record)
      } else {
        activePayments.value.push(record)
      }
      closeDialog('payment')
      if (openRcpt) {
        openReceiptDialog(record.customerId, record, 'payment')
      } else {
        showToast(
          `${isEdit ? 'Updated ৳ ' : 'Saved ৳ '}${formatTaka(amt)} payment`,
          'success',
          record.customerId,
          record
        )
      }
    }

    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (saving.value) return
      saving.value = true
      try {
        await callAppsScript({ action: 'addPayment', payment: record })
        commitLocalPayment()
      } catch (err) {
        showToast(`Could not save to Google Sheet: ${err?.message || err}`, 'error')
      } finally {
        saving.value = false
      }
      return
    }
    commitLocalPayment()
  }

  async function deletePayment(paymentId) {
    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (saving.value) return
      saving.value = true
      try {
        await callAppsScript({ action: 'deletePayment', paymentId })
        confirmDeletePaymentId.value = null
        activePayments.value = activePayments.value.filter((p) => p.id !== paymentId)
        showToast('Payment removed', 'info')
      } catch (err) {
        showToast(`Could not remove payment from Google Sheet: ${err?.message || err}`, 'error')
      } finally {
        saving.value = false
      }
      return
    }
    confirmDeletePaymentId.value = null
    activePayments.value = activePayments.value.filter((p) => p.id !== paymentId)
    showToast('Payment removed', 'info')
  }

  // Detail & Receipt Dialogs
  function openDetailDialog(customerId) {
    detailCustomerId.value = customerId
    detailTab.value = 'schedule'
    confirmDeleteCustomerId.value = null
    confirmDeletePaymentId.value = null
    dialogRefs.detail?.showModal()
    resetDialogScroll(dialogRefs.detail)
  }

  function openReceiptDialog(customerId, payment = null, mode = null) {
    const hasCustomer = activeCustomers.value.some((c) => c.id === customerId)
    if (!hasCustomer) {
      showToast('Customer record no longer exists', 'warning')
      return
    }
    receiptState.customerId = customerId
    receiptState.payment = payment || null
    receiptState.mode = mode || (payment ? 'payment' : 'ledger')
    dialogRefs.receipt?.showModal()
    resetDialogScroll(dialogRefs.receipt)
  }

  async function copyReceipt() {
    if (!receiptLedger.value) return
    const text = formatReceiptText({
      shopName: settings.shopName,
      customer: receiptLedger.value.customer,
      ledger: receiptLedger.value,
      payment: receiptState.payment,
      mode: receiptState.mode,
      lang: lang.value,
      today: today.value
    })
    const copyMsg =
      receiptState.mode === 'passbook'
        ? 'Full passbook copied'
        : receiptState.mode === 'payment'
          ? 'Receipt copied'
          : 'Statement copied'
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    showToast(copyMsg, 'success')
  }

  async function downloadReceiptJpg() {
    if (!receiptLedger.value || receiptExporting.value) return
    receiptExporting.value = true
    try {
      const canvas = await renderReceiptToCanvas({
        shopName: settings.shopName,
        customer: receiptLedger.value.customer,
        ledger: receiptLedger.value,
        payment: receiptState.payment,
        mode: receiptState.mode,
        lang: lang.value,
        today: today.value
      })
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94)
      const filename = buildReceiptFilename(
        settings.shopName,
        receiptState.mode,
        receiptLedger.value.customer.name,
        today.value
      )
      triggerBlobDownload(jpgBlob, filename)
      const msg =
        receiptState.mode === 'passbook'
          ? 'Passbook JPG saved'
          : receiptState.mode === 'payment'
            ? 'Receipt JPG saved'
            : 'Statement JPG saved'
      showToast(msg, 'success')
    } catch (err) {
      showToast(`Failed to save JPG: ${err?.message || err}`, 'error')
    } finally {
      receiptExporting.value = false
    }
  }

  async function shareReceiptImage() {
    if (!receiptLedger.value || receiptExporting.value) return
    receiptExporting.value = true
    try {
      const s = getReceiptStrings(lang.value)
      const mode = receiptState.mode
      const title =
        mode === 'payment' ? s.receiptTitle : mode === 'passbook' ? s.passbookTitle : s.statementTitle
      const customer = receiptLedger.value.customer
      const caption = `${settings.shopName || 'Shohag Shop'} — ${title} (${customer.name})`
      const canvas = await renderReceiptToCanvas({
        shopName: settings.shopName,
        customer,
        ledger: receiptLedger.value,
        payment: receiptState.payment,
        mode,
        lang: lang.value,
        today: today.value
      })
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94)
      const filename = buildReceiptFilename(settings.shopName, mode, customer.name, today.value)
      let canShareFiles = false
      let file = null
      if (typeof File === 'function' && navigator.share && navigator.canShare) {
        try {
          file = new File([jpgBlob], filename, { type: 'image/jpeg' })
          canShareFiles = Boolean(navigator.canShare({ files: [file] }))
        } catch {
          canShareFiles = false
        }
      }
      if (canShareFiles && file) {
        try {
          await navigator.share({ files: [file], title, text: caption })
          showToast('Image shared', 'success')
        } catch (shareErr) {
          if (!shareErr || shareErr.name !== 'AbortError') {
            triggerBlobDownload(jpgBlob, filename)
            showToast('JPG saved — attach it in WhatsApp', 'info')
          }
        }
        return
      }

      triggerBlobDownload(jpgBlob, filename)
      let copiedImage = false
      if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
        try {
          const pngBlob = await canvasToBlob(canvas, 'image/png')
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
          copiedImage = true
        } catch {
          copiedImage = false
        }
      }
      const pInfo = normalizeBdPhone(customer.phone)
      let popupBlocked = false
      if (pInfo) {
        const waWin = window.open(`https://wa.me/${pInfo.wa}`, '_blank', 'noopener,noreferrer')
        popupBlocked = !waWin
      }
      showToast(
        copiedImage
          ? popupBlocked
            ? 'JPG saved & image copied — open WhatsApp and paste (Ctrl+V)'
            : 'JPG saved & image copied — paste (Ctrl+V) or attach in WhatsApp'
          : popupBlocked
            ? 'JPG saved — open WhatsApp and attach it'
            : 'JPG saved — attach it in WhatsApp',
        'success'
      )
    } catch (err) {
      showToast(`Failed to share image: ${err?.message || err}`, 'error')
    } finally {
      receiptExporting.value = false
    }
  }

  // Stats Copy & CSV Export
  async function copyStatsSnapshot() {
    const s = businessStats.value
    const inv = s.investmentSummary || {}
    const bs = s.buyingSummary || {}
    const pb = s.profitBreakdown || {}
    const shopName = (settings.shopName || 'Shohag Shop').trim()
    const lines = [
      `*${shopName}* — EMI Stats Snapshot (${formatShortDate(today.value)})`,
      `Mode: ${modeLabel.value} | Customers: ${s.totalCustomers} (${s.activeCount} active, ${s.paidCount} paid off)`,
      `Remaining Due: ৳ ${formatTaka(s.totalRemainingDue)} | Due Till Today: ৳ ${formatTaka(s.totalDueTillToday)}`,
      `Overdue: ৳ ${formatTaka(s.totalOverdue)} (${s.overdueCount} accts, PAR ${s.parPct}%)`,
      `${s.dateRange.label} Collected: ৳ ${formatTaka(s.periodSummary.collectedAmount)} (${s.periodSummary.collectedCount} payments)`
    ]
    if (bs.dealsWithBuyingPrice > 0) {
      lines.push(
        `Internal Buying Cost (${bs.dealsWithBuyingPrice}/${s.totalCustomers} tracked): Cost ৳ ${formatTaka(bs.totalBuyingCost)} | True Profit ৳ ${formatTaka(bs.totalTrueExpectedProfit)} (ROI +${bs.trueRoiPct}%)`
      )
    }
    if (inv.dealsWithMarketPrice > 0) {
      lines.push(
        `Investment & Profit (${inv.dealsWithMarketPrice} tracked): Market ৳ ${formatTaka(inv.totalMarketPrice)} | Invested ৳ ${formatTaka(inv.totalPrincipalInvested)} | Cash Returned ৳ ${formatTaka(inv.cashReturnedOnTracked)} (${inv.capitalRecoveredPct}%)`
      )
      lines.push(
        `Expected Profit: ৳ ${formatTaka(pb.expectedProfit)} (ROI +${inv.roiPct}%) | Pro-Rata Earned: ৳ ${formatTaka(pb.proRataProfitEarned)} | Realized: ৳ ${formatTaka(pb.costFirstRealizedProfit)}`
      )
      if (inv.projectedBreakEven) {
        lines.push(`Est. Break-Even: ~${inv.projectedBreakEven.months}m (${inv.projectedBreakEven.targetLabel})`)
      }
    }
    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    showToast('Stats summary copied', 'success')
  }

  function exportStatsCsv() {
    const csvCell = (v) => {
      let s = String(v ?? '')
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
      return `"${s.replace(/"/g, '""')}"`
    }
    const s = businessStats.value
    const inv = s.investmentSummary || {}
    const bs = s.buyingSummary || {}
    const pb = s.profitBreakdown || {}
    const rows = [
      ['Section', 'Metric / Customer', 'Value / Item', 'Extra', 'Notes'],
      ['Summary', 'As of', formatShortDate(today.value), modeLabel.value, settings.shopName || 'Shohag Shop'],
      ['Summary', 'Total Customers', s.totalCustomers, `${s.activeCount} active`, `${s.paidCount} paid off`],
      ['Summary', 'Total Remaining Due', s.totalRemainingDue, `Collection Rate ${s.collectionPct}%`, ''],
      ['Summary', 'Due Till Today', s.totalDueTillToday, `Overdue ${s.totalOverdue}`, `PAR ${s.parPct}%`],
      ['Summary', `Date Range (${s.dateRange.label}) Collected`, s.periodSummary.collectedAmount, `${s.periodSummary.collectedCount} payments`, `Est profit ${pb.periodProfitCollected || 0}`],
      ['Summary', 'Cash Value Sold (Market)', inv.totalMarketPrice || 0, `${inv.dealsWithMarketPrice || 0} tracked deals`, ''],
      ['Summary', 'Capital Invested', inv.totalPrincipalInvested || 0, `Cash returned ${inv.cashReturnedOnTracked || 0}`, `${inv.capitalRecoveredPct || 0}% recovered`],
      ['Summary', 'Expected EMI Profit', pb.expectedProfit || 0, `ROI +${inv.roiPct || 0}%`, `Pro-rata earned ${pb.proRataProfitEarned || 0}, Realized ${pb.costFirstRealizedProfit || 0}`],
      ['Summary (Internal)', 'Total Buying Cost', bs.totalBuyingCost || 0, `${bs.dealsWithBuyingPrice || 0} tracked deals`, `${bs.missingBuyingPriceCount || 0} missing`],
      ['Summary (Internal)', 'True Expected Profit', bs.totalTrueExpectedProfit || 0, `True ROI +${bs.trueRoiPct || 0}%`, `Margin ${bs.totalRetailMargin || 0} + EMI ${bs.totalEmiChargeOnBuying || 0}`],
      [],
      ['Customer', 'Phone', 'Item', 'Overdue Days', 'Remaining Due']
    ]
    ledgers.value.forEach((l) => {
      rows.push([
        l.customer.name,
        l.customer.phone || '',
        l.customer.product || '',
        l.overdueDays || 0,
        l.remainingDue || 0
      ])
    })
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `shohag-stats-${today.value}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast('Stats CSV exported', 'success')
  }

  // Google Sheets API
  async function callAppsScript(payload, pinOverride) {
    if (!isOnline.value) throw new Error('Offline — internet connection required.')
    const url = settings.sheetUrl.trim()
    if (!url) throw new Error('Google Sheets URL not configured')
    const pinToSend =
      pinOverride !== undefined && pinOverride !== null
        ? pinOverride
        : verifiedPin.value || settings.sheetPin || ''
    const body = { ...payload, pin: pinToSend }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), 20000) : null
    let res
    try {
      res = await fetch(url, {
        method: 'POST',
        mode: 'cors',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        signal: controller?.signal
      })
    } catch (fetchErr) {
      if (fetchErr?.name === 'AbortError') {
        throw new Error('Server timed out — please try again.')
      }
      throw fetchErr
    } finally {
      if (timer) clearTimeout(timer)
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (!data?.ok) {
      const msg = data?.error || 'Apps Script returned an error'
      if (msg.toLowerCase().includes('invalid pin')) {
        pinVerifiedDate.value = ''
        pinExpiresOn.value = ''
        pinTier.value = ''
        verifiedPin.value = ''
        settings.sheetPin = ''
        settingsDraft.sheetPin = ''
        safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, '')
        safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, '')
        safeWriteStr(STORAGE_KEYS.PIN_TIER, '')
        safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, '')
        safeWriteJson(STORAGE_KEYS.SETTINGS, {
          shopName: settings.shopName,
          defaultLmonthPct: settings.defaultLmonthPct,
          sheetUrl: settings.sheetUrl,
          sheetPin: '',
          sheetDisconnected: Boolean(settings.sheetDisconnected)
        })
      }
      throw new Error(msg)
    }
    return data
  }

  function persistSettingsObj() {
    safeWriteJson(STORAGE_KEYS.SETTINGS, {
      shopName: settings.shopName,
      defaultLmonthPct: settings.defaultLmonthPct,
      sheetUrl: settings.sheetUrl,
      sheetPin: settings.sheetPin,
      sheetDisconnected: Boolean(settings.sheetDisconnected)
    })
  }

  function applyRemoteSettings(data) {
    if (data?.settings?.shopName) {
      settings.shopName = String(data.settings.shopName).trim() || settings.shopName
      settingsDraft.shopName = settings.shopName
      persistSettingsObj()
    }
  }

  function applyPinUnlock(code, auth) {
    const isMaster = Boolean(auth && auth.pinType === 'master')
    const expires = isMaster ? addMonthsIso(today.value, 1) : today.value
    pinExpiresOn.value = expires
    pinTier.value = isMaster ? 'master' : 'daily'
    pinVerifiedDate.value = today.value
    verifiedPin.value = code
    settings.sheetPin = code
    settingsDraft.sheetPin = code
    safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, pinVerifiedDate.value)
    safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, expires)
    safeWriteStr(STORAGE_KEYS.PIN_TIER, pinTier.value)
    safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, code)
    persistSettingsObj()
    return { isMaster, expires }
  }

  async function unlockWithPin() {
    const code = String(pinInput.value || '').trim()
    if (!code) {
      pinError.value = 'Enter PIN'
      return
    }
    pinError.value = ''
    pinChecking.value = true
    try {
      let auth = { pinType: 'daily', unlockDays: 1 }
      if (appMode.value === 'live' || !IS_LOCAL_HOST) {
        if (!settings.sheetUrl) throw new Error('Google Sheets URL not configured')
        const data = await callAppsScript({ action: 'sync' }, code)
        if (Array.isArray(data.customers)) liveCustomers.value = data.customers
        if (Array.isArray(data.payments)) livePayments.value = data.payments
        applyRemoteSettings(data)
        syncState.lastError = ''
        syncState.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        if (data.auth) auth = data.auth
      } else {
        const expectedDaily = safeReadStr(STORAGE_KEYS.DEMO_APP_PIN) || '1234'
        const expectedMaster = '9999'
        if (code === expectedMaster) {
          auth = { pinType: 'master', unlockDays: 30 }
        } else if (code === expectedDaily) {
          auth = { pinType: 'daily', unlockDays: 1 }
        } else {
          throw new Error('Invalid PIN. Please enter the correct PIN.')
        }
      }
      applyPinUnlock(code, auth)
      pinInput.value = ''
      showLoginPin.value = false
      showToast('Unlocked', 'success')
      nextTick(() => {
        checkUrlHashImport()
        maybeShowFirstTimeInstallPopup(800)
      })
    } catch (err) {
      pinError.value = String(err?.message || 'Invalid PIN')
    } finally {
      pinChecking.value = false
    }
  }

  function lockNow() {
    pinVerifiedDate.value = ''
    pinExpiresOn.value = ''
    pinTier.value = ''
    verifiedPin.value = ''
    settings.sheetPin = ''
    settingsDraft.sheetPin = ''
    pinInput.value = ''
    pinError.value = ''
    showLoginPin.value = false
    safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, '')
    safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, '')
    safeWriteStr(STORAGE_KEYS.PIN_TIER, '')
    safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, '')
    persistSettingsObj()
    ;['detail', 'customer', 'payment', 'receipt', 'install'].forEach(closeDialog)
    if (appMode.value === 'live' || !IS_LOCAL_HOST) {
      liveCustomers.value = []
      livePayments.value = []
    }
  }

  async function updateAppPin() {
    const pinStr = String(newAppPin.value || '').trim()
    if (!/^\d{4,8}$/.test(pinStr)) {
      showToast('Enter a 4 to 8 digit PIN', 'warning')
      return
    }
    pinSaving.value = true
    try {
      if (appMode.value === 'live' || !IS_LOCAL_HOST) {
        if (!settings.sheetUrl) throw new Error('Google Sheets URL not configured')
        const data = await callAppsScript({ action: 'saveSettings', appPin: pinStr })
        applyRemoteSettings(data)
      } else {
        safeWriteStr(STORAGE_KEYS.DEMO_APP_PIN, pinStr)
      }
      if (pinTier.value !== 'master') {
        verifiedPin.value = pinStr
        settings.sheetPin = pinStr
        settingsDraft.sheetPin = pinStr
        pinVerifiedDate.value = today.value
        pinExpiresOn.value = today.value
        safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, pinVerifiedDate.value)
        safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, pinExpiresOn.value)
        safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, pinStr)
        persistSettingsObj()
      }
      newAppPin.value = ''
      showToast('App PIN updated', 'success')
    } catch (err) {
      showToast(`Failed to update PIN: ${err?.message || err}`, 'error')
    } finally {
      pinSaving.value = false
    }
  }

  async function syncNow(showFeedback = false) {
    if (appMode.value !== 'live' || !settings.sheetUrl || syncState.syncing) return
    syncState.syncing = true
    syncState.lastError = ''
    try {
      const data = await callAppsScript({ action: 'sync' })
      if (Array.isArray(data.customers)) liveCustomers.value = data.customers
      if (Array.isArray(data.payments)) livePayments.value = data.payments
      applyRemoteSettings(data)
      syncState.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      if (showFeedback) showToast('Synced with Google Sheets', 'success')
    } catch (err) {
      syncState.lastError = String(err?.message || err)
      if (showFeedback) showToast(`Sync failed: ${syncState.lastError}`, 'error')
    } finally {
      syncState.syncing = false
    }
  }

  function openSyncDialog() {
    settingsDraft.shopName = settings.shopName
    settingsDraft.defaultLmonthPct = settings.defaultLmonthPct
    settingsDraft.sheetUrl = settings.sheetUrl
    settingsDraft.sheetPin = settings.sheetPin
    dialogRefs.sync?.showModal()
  }

  function persistSettingsFromDraft() {
    settings.shopName = (settingsDraft.shopName || 'Shohag Shop').trim()
    settings.defaultLmonthPct = Math.min(100, Math.max(0, Number(settingsDraft.defaultLmonthPct ?? 75)))
    settings.sheetUrl = (settingsDraft.sheetUrl || '').trim()
    settings.sheetPin = (settingsDraft.sheetPin || '').trim()
    persistSettingsObj()
  }

  function useDemoMode() {
    if (!IS_LOCAL_HOST) return
    appMode.value = 'demo'
    closeDialog('sync')
    showToast('Switched to Test Data mode', 'info')
  }

  function resetDemoData() {
    if (!IS_LOCAL_HOST) return
    const seed = createDemoDataset(today.value)
    demoCustomers.value = seed.customers
    demoPayments.value = seed.payments
    showToast('Test Data reset to defaults', 'info')
  }

  async function switchToLiveMode() {
    appMode.value = 'live'
    if (!settings.sheetUrl) {
      showToast('Paste your Google Sheet Web App URL to connect', 'info')
      nextTick(() => document.getElementById('syncUrlInput')?.focus())
      return
    }
    if (!isOnline.value) {
      showToast('Offline — internet connection required for Live Sync', 'warning')
      return
    }
    await syncNow(true)
    if (!syncState.lastError) closeDialog('sync')
  }

  async function connectAndSyncSheet() {
    settings.sheetDisconnected = false
    persistSettingsFromDraft()
    appMode.value = 'live'
    const pinToTry = String(settingsDraft.sheetPin || verifiedPin.value || '').trim()
    if (pinToTry) {
      syncState.syncing = true
      syncState.lastError = ''
      try {
        const data = await callAppsScript({ action: 'sync' }, pinToTry)
        if (Array.isArray(data.customers)) liveCustomers.value = data.customers
        if (Array.isArray(data.payments)) livePayments.value = data.payments
        applyRemoteSettings(data)
        applyPinUnlock(pinToTry, data.auth)
        syncState.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        closeDialog('sync')
        showToast('Synced with Google Sheets', 'success')
      } catch (err) {
        syncState.lastError = String(err?.message || err)
        showToast(`Sync failed: ${syncState.lastError}`, 'error')
      } finally {
        syncState.syncing = false
      }
    } else {
      lockNow()
      closeDialog('sync')
      showToast('Sheet connected — unlock with PIN', 'info')
    }
  }

  function disconnectSheet() {
    settings.sheetDisconnected = true
    settingsDraft.sheetUrl = ''
    settingsDraft.sheetPin = ''
    syncState.lastError = ''
    syncState.lastSyncedAt = ''
    persistSettingsFromDraft()
    liveCustomers.value = []
    livePayments.value = []
    lockNow()
    showToast('Disconnected Google Sheet', 'info')
  }

  function useDefaultSheet() {
    settingsDraft.sheetUrl = DEFAULT_SHEET_URL
    return connectAndSyncSheet()
  }

  async function saveShopPreferences() {
    const nextName = (settingsDraft.shopName || 'Shohag Shop').trim()
    const nextPct = Math.min(100, Math.max(0, Number(settingsDraft.defaultLmonthPct ?? 75)))
    if ((appMode.value === 'live' || !IS_LOCAL_HOST) && settings.sheetUrl && isUnlocked.value) {
      if (saving.value) return
      saving.value = true
      try {
        const data = await callAppsScript({ action: 'saveSettings', shopName: nextName })
        applyRemoteSettings(data)
      } catch (err) {
        showToast(`Could not save to Google Sheet: ${err?.message || err}`, 'error')
        return
      } finally {
        saving.value = false
      }
    }
    settings.shopName = nextName
    settingsDraft.shopName = nextName
    settings.defaultLmonthPct = nextPct
    persistSettingsObj()
    showToast('Preferences saved', 'success')
  }

  // Backup & Restore
  function exportJsonBackup() {
    const payload = {
      app: 'shohag-shop-due-tracker',
      version: APP_VERSION,
      mode: appMode.value,
      exportedAt: new Date().toISOString(),
      customers: activeCustomers.value,
      payments: activePayments.value
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `shohag-due-${appMode.value}-${today.value}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast('Backup exported', 'success')
  }

  function importJsonBackup(e) {
    const file = e.target?.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'))
        if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.payments)) {
          throw new Error('Invalid backup format')
        }
        if (appMode.value === 'live' || !IS_LOCAL_HOST) {
          saving.value = true
          try {
            const data = await callAppsScript({
              action: 'bulkPush',
              customers: parsed.customers,
              payments: parsed.payments
            })
            if (Array.isArray(data.customers)) liveCustomers.value = data.customers
            if (Array.isArray(data.payments)) livePayments.value = data.payments
            applyRemoteSettings(data)
            showToast(`Imported ${parsed.customers.length} customers to Google Sheet`, 'success')
          } finally {
            saving.value = false
          }
        } else {
          activeCustomers.value = parsed.customers
          activePayments.value = parsed.payments
          showToast(`Imported ${parsed.customers.length} customers into ${modeLabel.value}`, 'success')
        }
      } catch (err) {
        showToast(`Import failed: ${err?.message || 'Could not import backup file'}`, 'error')
      } finally {
        e.target.value = ''
      }
    }
    reader.readAsText(file)
  }

  // PWA Install
  const isIosBrowser = (() => {
    try {
      return /iphone|ipad|ipod/i.test(String(navigator.userAgent || '')) && !window.MSStream
    } catch {
      return false
    }
  })()

  function isRunningStandalone() {
    try {
      return Boolean(
        window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
      )
    } catch {
      return false
    }
  }
  function hasSeenInstallPrompt() {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEYS.INSTALL_SEEN))
    } catch {
      return false
    }
  }
  function markInstallPromptSeen() {
    try {
      localStorage.setItem(STORAGE_KEYS.INSTALL_SEEN, '1')
    } catch {}
  }
  function maybeShowFirstTimeInstallPopup(delayMs = 600) {
    if (!isUnlocked.value || isRunningStandalone() || hasSeenInstallPrompt()) return
    setTimeout(() => {
      if (!isUnlocked.value || isRunningStandalone() || hasSeenInstallPrompt()) return
      const dlg = dialogRefs.install
      if (!dlg || dlg.open) return
      if (document.querySelector('dialog[open]')) return
      dlg.showModal()
    }, delayMs)
  }
  async function triggerInstall() {
    const promptEvent = window.__deferredInstallPrompt
    closeDialog('install')
    if (!promptEvent) return
    try {
      promptEvent.prompt()
      await promptEvent.userChoice
    } catch {
      // Prompt may be dismissed or invalidated by the browser
    } finally {
      window.__deferredInstallPrompt = null
      canInstall.value = false
      markInstallPromptSeen()
    }
  }
  function dismissInstallBanner() {
    markInstallPromptSeen()
    closeDialog('install')
  }

  function refreshTodayDate() {
    const nowDate = todayIso()
    if (nowDate !== today.value) today.value = nowDate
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

  storeInstance = {
    // constants
    APP_VERSION,
    APP_RELEASE_DATE,
    DEFAULT_SHEET_URL,
    isLocalDev: IS_LOCAL_HOST,
    tabs: TABS,
    statsDatePresets: STATS_DATE_PRESETS,
    statsSubTabs: STATS_SUB_TABS,
    langOptions,
    // helpers
    formatTaka,
    formatCompactTaka,
    formatShortDate,
    getCustomerTotalEmiPrice,
    phoneInfo,
    statusBadgeClass,
    statusBadgeText,
    whatsAppReminderUrl,
    // core state
    today,
    isOnline,
    appMode,
    modeLabel,
    modeDotClass,
    settings,
    settingsDraft,
    showPin,
    activeCustomers,
    activePayments,
    ledgers,
    metrics,
    collectionPct,
    businessStats,
    mobileTableView,
    toggleMobileTableView,
    activeTab,
    onTabKeydown,
    searchQuery,
    filter,
    sortBy,
    paymentSearchQuery,
    syncState,
    canInstall,
    isIosBrowser,
    toastElRef,
    toast,
    showToast,
    openToastReceipt,
    themeMode,
    resolvedTheme,
    systemTheme,
    applyThemeToDom,
    applyThemeChoice,
    toggleTheme,
    lang,
    setLang,
    receiptStrings,
    // refs
    dialogRefs,
    inputRefs,
    resetDialogScroll,
    closeDialog,
    // auth
    pinVerifiedDate,
    pinExpiresOn,
    pinTier,
    verifiedPin,
    pinInput,
    pinError,
    pinChecking,
    showLoginPin,
    newAppPin,
    pinSaving,
    saving,
    loadingLive,
    isUnlocked,
    pinStatusText,
    unlockWithPin,
    lockNow,
    updateAppPin,
    // stats state
    statsRangePreset,
    statsCustomFrom,
    statsCustomTo,
    statsSubTab,
    selectStatsPreset,
    onStatsCustomDateInput,
    resetStatsDateRange,
    jumpToStatusFilter,
    jumpToOverdue,
    copyStatsSnapshot,
    exportStatsCsv,
    // filtered views
    customerFilterCounts,
    filteredLedgers,
    overdueLedgers,
    dueSoonLedgers,
    enrichedPayments,
    missingBuyingPriceLedgers,
    // form states & computeds
    customerForm,
    customerErrors,
    previewTotalDue,
    previewBuyingProfit,
    previewScheduleSummary,
    paymentTargetId,
    paymentForm,
    paymentError,
    paymentTargetLedger,
    previewRemainingAfterPayment,
    detailCustomerId,
    detailTab,
    detailLedger,
    detailDealInfo,
    confirmDeleteCustomerId,
    confirmDeletePaymentId,
    receiptState,
    receiptLedger,
    receiptExporting,
    whatsAppReceiptUrl,
    // actions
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
    deleteCustomer,
    openPaymentDialog,
    openEditPaymentDialog,
    openPaymentFromDetail,
    savePayment,
    deletePayment,
    openDetailDialog,
    openReceiptDialog,
    copyReceipt,
    downloadReceiptJpg,
    shareReceiptImage,
    syncNow,
    openSyncDialog,
    useDemoMode,
    resetDemoData,
    switchToLiveMode,
    connectAndSyncSheet,
    disconnectSheet,
    useDefaultSheet,
    saveShopPreferences,
    exportJsonBackup,
    importJsonBackup,
    isRunningStandalone,
    markInstallPromptSeen,
    maybeShowFirstTimeInstallPopup,
    triggerInstall,
    dismissInstallBanner,
    refreshTodayDate,
    checkUrlHashImport,
    darkMql
  }
  return storeInstance
}

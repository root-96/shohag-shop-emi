import { ref } from 'vue'
import {
  APP_RELEASE_DATE,
  APP_VERSION,
  DEFAULT_SHEET_URL,
  DEFAULT_SHOP_NAME,
  IS_LOCAL_HOST,
  STATS_DATE_PRESETS,
  STATS_SUB_TABS,
  TABS
} from '../utils/constants.js'
import { formatShortDate, todayIso } from '../utils/date.js'
import {
  formatCompactTaka,
  formatTaka,
  getCustomerTotalEmiPrice,
  isZeroValue,
  normalizeBdPhone
} from '../utils/format.js'
import { statusBadgeClass, statusBadgeText } from '../utils/ledger.js'
import { createAuthSyncStore } from './useAuthSync.js'
import { createCustomerFormStore } from './useCustomerForm.js'
import { createCustomersStore } from './useCustomers.js'
import { createPaymentsStore } from './usePayments.js'
import { createReceiptStore } from './useReceipt.js'
import { createStatsStore } from './useStats.js'
import { createUiStore } from './useUi.js'

let storeInstance = null

export function useAppStore() {
  if (storeInstance) return storeInstance

  const today = ref(todayIso())
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)

  // Late-bound cross-module references (no circular imports)
  let auth = null
  let customerForm = null
  let receipt = null

  const ui = createUiStore({
    getIsUnlocked: () => Boolean(auth?.isUnlocked.value),
    openReceiptDialog: (...args) => receipt?.openReceiptDialog(...args)
  })

  auth = createAuthSyncStore({
    today,
    isOnline,
    dialogRefs: ui.dialogRefs,
    closeDialog: ui.closeDialog,
    showToast: ui.showToast,
    onAfterUnlock: () => {
      customerForm?.checkUrlHashImport()
      ui.maybeShowFirstTimeInstallPopup(800)
    }
  })

  const runLiveMutation = async (payload, commitLocal, errorPrefix = 'Could not save to Google Sheet') => {
    if (auth.appMode.value === 'live' || !IS_LOCAL_HOST) {
      if (auth.saving.value) return false
      auth.saving.value = true
      try {
        await auth.callAppsScript(payload)
        commitLocal()
        return true
      } catch (err) {
        ui.showToast(`${errorPrefix}: ${err?.message || err}`, 'error')
        return false
      } finally {
        auth.saving.value = false
      }
    }
    commitLocal()
    return true
  }

  const customers = createCustomersStore({
    today,
    activeCustomers: auth.activeCustomers,
    activePayments: auth.activePayments,
    dialogRefs: ui.dialogRefs,
    resetDialogScroll: ui.resetDialogScroll,
    closeDialog: ui.closeDialog,
    runLiveMutation,
    showToast: ui.showToast
  })

  customerForm = createCustomerFormStore({
    today,
    appMode: auth.appMode,
    settings: auth.settings,
    activeCustomers: auth.activeCustomers,
    missingBuyingPriceLedgers: customers.missingBuyingPriceLedgers,
    filter: customers.filter,
    saving: auth.saving,
    activeTab: ui.activeTab,
    dialogRefs: ui.dialogRefs,
    inputRefs: ui.inputRefs,
    resetDialogScroll: ui.resetDialogScroll,
    closeDialog: ui.closeDialog,
    runLiveMutation,
    callAppsScript: auth.callAppsScript,
    showToast: ui.showToast
  })

  receipt = createReceiptStore({
    today,
    settings: auth.settings,
    lang: ui.lang,
    activeCustomers: auth.activeCustomers,
    ledgers: customers.ledgers,
    dialogRefs: ui.dialogRefs,
    resetDialogScroll: ui.resetDialogScroll,
    showToast: ui.showToast
  })

  const payments = createPaymentsStore({
    today,
    appMode: auth.appMode,
    settings: auth.settings,
    activePayments: auth.activePayments,
    customerById: customers.customerById,
    ledgers: customers.ledgers,
    saving: auth.saving,
    dialogRefs: ui.dialogRefs,
    inputRefs: ui.inputRefs,
    resetDialogScroll: ui.resetDialogScroll,
    closeDialog: ui.closeDialog,
    runLiveMutation,
    callAppsScript: auth.callAppsScript,
    showToast: ui.showToast,
    openReceiptDialog: receipt.openReceiptDialog
  })

  const stats = createStatsStore({
    today,
    ledgers: customers.ledgers,
    activePayments: auth.activePayments,
    metrics: customers.metrics,
    settings: auth.settings,
    modeLabel: auth.modeLabel,
    filter: customers.filter,
    activeTab: ui.activeTab,
    showToast: ui.showToast
  })

  function openDetailDialog(customerId) {
    customers.openDetailDialog(customerId, () => {
      payments.confirmDeletePaymentId.value = null
    })
  }

  function phoneInfo(raw) {
    return normalizeBdPhone(raw)
  }

  function refreshTodayDate() {
    const nowDate = todayIso()
    if (nowDate !== today.value) today.value = nowDate
  }

  storeInstance = {
    // constants
    APP_VERSION,
    APP_RELEASE_DATE,
    DEFAULT_SHEET_URL,
    DEFAULT_SHOP_NAME,
    isLocalDev: IS_LOCAL_HOST,
    tabs: TABS,
    statsDatePresets: STATS_DATE_PRESETS,
    statsSubTabs: STATS_SUB_TABS,
    // helpers
    formatTaka,
    formatCompactTaka,
    formatShortDate,
    getCustomerTotalEmiPrice,
    isZeroValue,
    phoneInfo,
    statusBadgeClass,
    statusBadgeText,
    refreshTodayDate,
    // core refs
    today,
    isOnline,
    // spread domain stores (preserves exact singleton API contract)
    ...ui,
    ...auth,
    ...customers,
    ...customerForm,
    ...payments,
    ...receipt,
    ...stats,
    // wrapped cross-module action
    openDetailDialog
  }

  return storeInstance
}

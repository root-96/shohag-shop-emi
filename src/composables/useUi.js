import { computed, nextTick, reactive, ref } from 'vue'
import { STORAGE_KEYS, TABS } from '../utils/constants.js'
import { getReceiptStrings } from '../utils/receipt.js'
import { safeReadStr, safeWriteStr } from '../utils/storage.js'

export function createUiStore({ getIsUnlocked, openReceiptDialog }) {
  // Mobile table/card toggle
  const mobileTableView = ref(safeReadStr(STORAGE_KEYS.MOBILE_VIEW) === 'table' ? 'table' : 'cards')
  function toggleMobileTableView() {
    mobileTableView.value = mobileTableView.value === 'cards' ? 'table' : 'cards'
    safeWriteStr(STORAGE_KEYS.MOBILE_VIEW, mobileTableView.value)
  }

  // Tabs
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
      const s = safeReadStr(STORAGE_KEYS.THEME)
      return s === 'light' || s === 'dark' ? s : 'system'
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
    safeWriteStr(STORAGE_KEYS.THEME, mode === 'light' || mode === 'dark' ? mode : '')
    applyThemeToDom(mode)
  }

  function toggleTheme() {
    const target = resolvedTheme.value === 'dark' ? 'light' : 'dark'
    applyThemeChoice(target === systemTheme.value ? 'system' : target)
  }

  // Language (EN / BN)
  const lang = ref(safeReadStr(STORAGE_KEYS.LANG) === 'bn' ? 'bn' : 'en')
  const langOptions = [
    { value: 'en', label: 'English' },
    { value: 'bn', label: 'বাংলা' }
  ]
  const receiptStrings = computed(() => getReceiptStrings(lang.value))
  function setLang(code) {
    lang.value = code === 'bn' ? 'bn' : 'en'
    safeWriteStr(STORAGE_KEYS.LANG, lang.value)
  }

  // Dialog & input refs registry (plain objects so native DOM nodes are never proxied)
  const dialogRefs = {
    sync: null,
    customer: null,
    payment: null,
    detail: null,
    receipt: null,
    install: null
  }
  const inputRefs = {
    custName: null,
    custProduct: null,
    custBuyingPrice: null,
    custTotalDue: null,
    payAmount: null
  }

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

  // PWA Install
  const canInstall = ref(Boolean(typeof window !== 'undefined' && window.__deferredInstallPrompt))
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
    return Boolean(safeReadStr(STORAGE_KEYS.INSTALL_SEEN))
  }
  function markInstallPromptSeen() {
    safeWriteStr(STORAGE_KEYS.INSTALL_SEEN, '1')
  }
  function maybeShowFirstTimeInstallPopup(delayMs = 600) {
    if (!getIsUnlocked() || isRunningStandalone() || hasSeenInstallPrompt()) return
    setTimeout(() => {
      if (!getIsUnlocked() || isRunningStandalone() || hasSeenInstallPrompt()) return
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

  return {
    mobileTableView,
    toggleMobileTableView,
    activeTab,
    onTabKeydown,
    canInstall,
    isIosBrowser,
    toastElRef,
    toast,
    showToast,
    openToastReceipt,
    darkMql,
    systemTheme,
    themeMode,
    resolvedTheme,
    applyThemeToDom,
    applyThemeChoice,
    toggleTheme,
    lang,
    langOptions,
    receiptStrings,
    setLang,
    dialogRefs,
    inputRefs,
    resetDialogScroll,
    closeDialog,
    isRunningStandalone,
    hasSeenInstallPrompt,
    markInstallPromptSeen,
    maybeShowFirstTimeInstallPopup,
    triggerInstall,
    dismissInstallBanner
  }
}

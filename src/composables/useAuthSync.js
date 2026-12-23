import { computed, nextTick, reactive, ref, watch } from 'vue'
import { triggerBlobDownload } from '../utils/browser.js'
import {
  APP_VERSION,
  DEFAULT_SHEET_URL,
  DEFAULT_SHOP_NAME,
  IS_LOCAL_HOST,
  STORAGE_KEYS
} from '../utils/constants.js'
import { addMonthsIso } from '../utils/date.js'
import { createDemoDataset } from '../utils/demo.js'
import { safeReadJson, safeReadStr, safeWriteJson, safeWriteStr } from '../utils/storage.js'

export function createAuthSyncStore({
  today,
  isOnline,
  dialogRefs,
  closeDialog,
  showToast,
  onAfterUnlock
}) {
  const savedSettings = safeReadJson(STORAGE_KEYS.SETTINGS, {})
  const settings = reactive({
    shopName: DEFAULT_SHOP_NAME,
    defaultLmonthPct: 75,
    sheetUrl: DEFAULT_SHEET_URL,
    sheetPin: '',
    sheetDisconnected: false,
    ...savedSettings
  })
  if (!settings.sheetDisconnected && !String(settings.sheetUrl || '').trim()) {
    settings.sheetUrl = DEFAULT_SHEET_URL
  }

  const settingsDraft = reactive({
    shopName: settings.shopName,
    defaultLmonthPct: settings.defaultLmonthPct,
    sheetUrl: settings.sheetUrl,
    sheetPin: settings.sheetPin
  })
  const showPin = ref(false)

  const initialMode = (() => {
    if (!IS_LOCAL_HOST) return 'live'
    const stored = safeReadStr(STORAGE_KEYS.MODE)
    if (stored === 'demo' || stored === 'live') return stored
    return settings.sheetUrl ? 'live' : 'demo'
  })()
  const appMode = ref(initialMode)

  // Scrub cached live data so live records always come from Google Sheets
  ;[
    STORAGE_KEYS.LIVE_CUSTOMERS,
    STORAGE_KEYS.LIVE_PAYMENTS,
    STORAGE_KEYS.LIVE_QUEUE,
    'shohag_due_customers_v1',
    'shohag_due_payments_v1',
    ...(IS_LOCAL_HOST ? [] : [STORAGE_KEYS.DEMO_CUSTOMERS, STORAGE_KEYS.DEMO_PAYMENTS])
  ].forEach((k) => safeWriteStr(k, ''))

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
  watch(appMode, (val) => safeWriteStr(STORAGE_KEYS.MODE, val))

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

  const syncState = reactive({
    syncing: false,
    lastSyncedAt: '',
    lastError: ''
  })

  const modeLabel = computed(() => (appMode.value === 'demo' ? 'Test Data' : 'Live Sync'))
  const modeDotClass = computed(() => {
    if (appMode.value === 'demo') return 'mode-dot-demo'
    if (syncState.lastError) return 'mode-dot-live-err'
    if (!settings.sheetUrl) return 'mode-dot-live-pending'
    return 'mode-dot-live-ok'
  })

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
  watch(isUnlocked, (unlocked, prevUnlocked) => {
    if (prevUnlocked && !unlocked) {
      ;['detail', 'customer', 'payment', 'receipt', 'install'].forEach(closeDialog)
      if (appMode.value === 'live' || !IS_LOCAL_HOST) {
        liveCustomers.value = []
        livePayments.value = []
      }
    }
  })
  const pinStatusText = computed(() => (isUnlocked.value ? 'Unlocked' : 'Locked'))

  function persistSettingsObj() {
    safeWriteJson(STORAGE_KEYS.SETTINGS, {
      shopName: settings.shopName,
      defaultLmonthPct: settings.defaultLmonthPct,
      sheetUrl: settings.sheetUrl,
      sheetPin: settings.sheetPin,
      sheetDisconnected: Boolean(settings.sheetDisconnected)
    })
  }

  function persistSettingsFromDraft() {
    settings.shopName = (settingsDraft.shopName || DEFAULT_SHOP_NAME).trim()
    settings.defaultLmonthPct = Math.min(100, Math.max(0, Number(settingsDraft.defaultLmonthPct ?? 75)))
    settings.sheetUrl = (settingsDraft.sheetUrl || '').trim()
    settings.sheetPin = (settingsDraft.sheetPin || '').trim()
    persistSettingsObj()
  }

  function applyRemoteSettings(data) {
    if (data?.settings?.shopName) {
      settings.shopName = String(data.settings.shopName).trim() || settings.shopName
      settingsDraft.shopName = settings.shopName
      persistSettingsObj()
    }
  }

  function persistPinSession({ date, expires, tier, pin }) {
    pinVerifiedDate.value = date
    pinExpiresOn.value = expires
    pinTier.value = tier
    verifiedPin.value = pin
    settings.sheetPin = pin
    settingsDraft.sheetPin = pin
    safeWriteStr(STORAGE_KEYS.PIN_VERIFIED_DATE, date)
    safeWriteStr(STORAGE_KEYS.PIN_EXPIRES_ON, expires)
    safeWriteStr(STORAGE_KEYS.PIN_TIER, tier)
    safeWriteStr(STORAGE_KEYS.VERIFIED_PIN, pin)
    persistSettingsObj()
  }

  function clearPinSession() {
    persistPinSession({ date: '', expires: '', tier: '', pin: '' })
  }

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
        clearPinSession()
      }
      throw new Error(msg)
    }
    return data
  }

  function applyPinUnlock(code, auth) {
    const isMaster = Boolean(auth && auth.pinType === 'master')
    const expires = isMaster ? addMonthsIso(today.value, 1) : today.value
    persistPinSession({
      date: today.value,
      expires,
      tier: isMaster ? 'master' : 'daily',
      pin: code
    })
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
      nextTick(() => onAfterUnlock?.())
    } catch (err) {
      pinError.value = String(err?.message || 'Invalid PIN')
    } finally {
      pinChecking.value = false
    }
  }

  function lockNow() {
    clearPinSession()
    pinInput.value = ''
    pinError.value = ''
    showLoginPin.value = false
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
        persistPinSession({
          date: today.value,
          expires: today.value,
          tier: pinTier.value || 'daily',
          pin: pinStr
        })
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
    const nextName = (settingsDraft.shopName || DEFAULT_SHOP_NAME).trim()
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
    triggerBlobDownload(blob, `shohag-due-${appMode.value}-${today.value}.json`, 1000)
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

  function isSettingsFieldDirty(field) {
    if (field === 'defaultLmonthPct') {
      const cur = settingsDraft.defaultLmonthPct
      const base = settings.defaultLmonthPct
      const curEmpty = cur === '' || cur === null || cur === undefined
      const baseEmpty = base === '' || base === null || base === undefined
      if (curEmpty && baseEmpty) return false
      if (curEmpty || baseEmpty) return true
      return Number(cur) !== Number(base)
    }
    return String(settingsDraft[field] ?? '').trim() !== String(settings[field] ?? '').trim()
  }

  return {
    settings,
    settingsDraft,
    isSettingsFieldDirty,
    showPin,
    appMode,
    modeLabel,
    modeDotClass,
    activeCustomers,
    activePayments,
    syncState,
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
    callAppsScript,
    unlockWithPin,
    lockNow,
    updateAppPin,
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
    importJsonBackup
  }
}

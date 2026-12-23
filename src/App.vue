<script setup>
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAppStore } from './composables/useAppStore.js'
import { STORAGE_KEYS } from './utils/constants.js'
import PinLockScreen from './components/PinLockScreen.vue'
import TopBar from './components/TopBar.vue'
import SummaryBar from './components/SummaryBar.vue'
import ModeBanner from './components/ModeBanner.vue'
import AppTabs from './components/AppTabs.vue'
import CustomersTab from './components/CustomersTab.vue'
import AlertsTab from './components/AlertsTab.vue'
import PaymentsTab from './components/PaymentsTab.vue'
import SettingsTab from './components/SettingsTab.vue'
import ToastPopover from './components/ToastPopover.vue'

const StatsTab = defineAsyncComponent(() => import('./components/StatsTab.vue'))
import SyncDialog from './components/dialogs/SyncDialog.vue'
import CustomerDialog from './components/dialogs/CustomerDialog.vue'
import PaymentDialog from './components/dialogs/PaymentDialog.vue'
import DetailDialog from './components/dialogs/DetailDialog.vue'
import ReceiptDialog from './components/dialogs/ReceiptDialog.vue'
import InstallDialog from './components/dialogs/InstallDialog.vue'

const store = useAppStore()
const statsLoaded = ref(store.activeTab.value === 'stats')
watch(
  () => store.activeTab.value,
  (tab) => {
    if (tab === 'stats') statsLoaded.value = true
  }
)

function setupDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return
  const dialogs = document.querySelectorAll('dialog[closedby="any"]')
  const outside = (e, dlg) => {
    const r = dlg.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
  dialogs.forEach((dlg) => {
    let pressedOutside = false
    dlg.addEventListener('pointerdown', (e) => {
      pressedOutside = dlg.open && outside(e, dlg)
    })
    dlg.addEventListener('pointerup', (e) => {
      if (pressedOutside && dlg.open && outside(e, dlg)) dlg.close()
      pressedOutside = false
    })
  })
}

const onDarkMqlChange = (e) => {
  store.systemTheme.value = e.matches ? 'dark' : 'light'
  store.applyThemeToDom(store.themeMode.value)
}

const onStorageEvent = (e) => {
  if (e.key === STORAGE_KEYS.THEME) {
    const nextMode = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system'
    store.themeMode.value = nextMode
    store.applyThemeToDom(nextMode)
  }
}

const onWheelNumberBlur = () => {
  const el = document.activeElement
  if (el && el.tagName === 'INPUT' && el.type === 'number') el.blur()
}

const onBeforeInstallPrompt = (e) => {
  e.preventDefault()
  window.__deferredInstallPrompt = e
  store.canInstall.value = true
  store.maybeShowFirstTimeInstallPopup(600)
}

const onAppInstalled = () => {
  store.canInstall.value = false
  window.__deferredInstallPrompt = null
  store.markInstallPromptSeen()
  store.closeDialog('install')
}

const onVisibilityChange = () => {
  if (document.visibilityState === 'visible') store.refreshTodayDate()
}

const onOnline = () => {
  store.isOnline.value = true
  if (store.isUnlocked.value && store.appMode.value === 'live' && store.settings.sheetUrl) {
    store.syncNow(false)
  }
}

const onOffline = () => {
  store.isOnline.value = false
}

const onHashChange = () => {
  if (store.isUnlocked.value) store.checkUrlHashImport()
}

const onBeforeUnload = (e) => {
  const dirtyCustomer = Boolean(store.dialogRefs.customer?.open && store.hasUnsavedCustomerChanges())
  const dirtyPayment = Boolean(store.dialogRefs.payment?.open && store.hasUnsavedPaymentChanges())
  if (dirtyCustomer || dirtyPayment) {
    e.preventDefault()
    e.returnValue = ''
  }
}

onMounted(async () => {
  setupDialogLightDismissFallback()

  if (store.darkMql) {
    store.darkMql.addEventListener('change', onDarkMqlChange)
  }

  window.addEventListener('storage', onStorageEvent)
  document.addEventListener('wheel', onWheelNumberBlur, { passive: true })
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.addEventListener('appinstalled', onAppInstalled)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('focus', store.refreshTodayDate)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  window.addEventListener('hashchange', onHashChange)
  window.addEventListener('beforeunload', onBeforeUnload)

  if (store.isUnlocked.value && store.appMode.value === 'live' && store.settings.sheetUrl) {
    store.loadingLive.value = true
    try {
      await store.syncNow(false)
    } finally {
      store.loadingLive.value = false
    }
  }

  if (store.isUnlocked.value) {
    if (window.__deferredInstallPrompt) store.maybeShowFirstTimeInstallPopup(600)
    else if (store.isIosBrowser && !store.isRunningStandalone()) store.maybeShowFirstTimeInstallPopup(1200)
    store.checkUrlHashImport()
  }
})

onBeforeUnmount(() => {
  if (store.darkMql) {
    store.darkMql.removeEventListener('change', onDarkMqlChange)
  }
  window.removeEventListener('storage', onStorageEvent)
  document.removeEventListener('wheel', onWheelNumberBlur)
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  window.removeEventListener('appinstalled', onAppInstalled)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('focus', store.refreshTodayDate)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  window.removeEventListener('hashchange', onHashChange)
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <PinLockScreen v-if="!store.isUnlocked.value" />

  <template v-else>
    <main v-if="store.loadingLive.value" class="pin-gate d-flex align-items-center justify-content-center p-3">
      <div class="ledger-card p-4 text-center" style="max-width: 340px; width: 100%;">
        <div class="spinner-border text-primary mb-3" role="status" aria-label="Loading live data"></div>
        <h1 class="h6 fw-bold mb-1" translate="no">{{ store.settings.shopName || store.DEFAULT_SHOP_NAME }}</h1>
        <p class="small mb-0" style="color: var(--ink-muted);">Loading live data from Google Sheet…</p>
      </div>
    </main>

    <template v-else>
      <TopBar />
      <SummaryBar />

      <main class="container-lg my-3">
        <ModeBanner />
        <AppTabs />

        <CustomersTab v-show="store.activeTab.value === 'customers'" />
        <AlertsTab v-show="store.activeTab.value === 'alerts'" />
        <PaymentsTab v-show="store.activeTab.value === 'payments'" />
        <StatsTab v-if="statsLoaded" v-show="store.activeTab.value === 'stats'" />
        <SettingsTab v-show="store.activeTab.value === 'settings'" />
      </main>

      <div v-if="store.activeTab.value === 'customers' || store.activeTab.value === 'alerts'" class="mobile-save-dock d-md-none">
        <button type="button" class="btn btn-accent w-100 fw-semibold" @click="store.openNewCustomerDialog">
          <i class="bi bi-person-plus me-1" aria-hidden="true"></i>Add customer
        </button>
      </div>
    </template>
  </template>

  <ToastPopover />
  <SyncDialog />
  <CustomerDialog />
  <PaymentDialog />
  <DetailDialog />
  <ReceiptDialog />
  <InstallDialog />
</template>

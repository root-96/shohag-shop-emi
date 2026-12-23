<script setup>
import { useAppStore } from '../../composables/useAppStore.js'

const store = useAppStore()
const iconUrl = `${import.meta.env.BASE_URL}icon-192.png`
</script>

<template>
  <dialog
    id="installDialog"
    :ref="(el) => (store.dialogRefs.install = el)"
    class="native-dialog install-dialog"
    closedby="any"
    aria-labelledby="installDialogTitle"
    @close="store.dismissInstallBanner"
  >
    <div class="dialog-header p-3 border-bottom d-flex align-items-center justify-content-between gap-2">
      <div class="d-flex align-items-center gap-2 min-w-0">
        <img :src="iconUrl" :alt="(store.settings.shopName || store.DEFAULT_SHOP_NAME) + ' app icon'" class="install-app-icon" width="42" height="42">
        <div class="min-w-0">
          <h2 id="installDialogTitle" class="h6 mb-0 fw-bold text-truncate">
            Install {{ store.settings.shopName || store.DEFAULT_SHOP_NAME }}
          </h2>
          <div class="small text-truncate" style="color: var(--ink-muted);">Fast home-screen app · live Google Sheet sync</div>
        </div>
      </div>
      <button type="button" class="btn-close flex-shrink-0" aria-label="Close" @click="store.dismissInstallBanner"></button>
    </div>

    <div class="dialog-body">
      <ul class="install-perks">
        <li class="d-flex align-items-center gap-2">
          <i class="bi bi-lightning-charge-fill" style="color: var(--accent-brand);" aria-hidden="true"></i>
          <span>Open in 1 tap right from your home screen or desktop</span>
        </li>
        <li class="d-flex align-items-center gap-2">
          <i class="bi bi-bar-chart-line-fill" style="color: var(--accent-brand);" aria-hidden="true"></i>
          <span>Check customer dues, receipts &amp; stats anytime</span>
        </li>
        <li class="d-flex align-items-center gap-2">
          <i class="bi bi-cloud-check-fill" style="color: var(--profit-ink);" aria-hidden="true"></i>
          <span>Auto-syncs payments with your Google Sheet</span>
        </li>
      </ul>

      <div v-if="store.canInstall.value" class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-accent flex-grow-1 fw-semibold" @click="store.triggerInstall">
          <i class="bi bi-download me-1" aria-hidden="true"></i>Install App
        </button>
        <button type="button" class="btn btn-outline-secondary" @click="store.dismissInstallBanner">
          Not now
        </button>
      </div>

      <div v-else-if="store.isIosBrowser" class="d-flex flex-column gap-2">
        <div class="p-2 rounded-3 small" style="background: var(--surface-subtle); border: 1px solid var(--line);">
          <div>1. Tap the <strong>Share</strong> icon <i class="bi bi-box-arrow-up mx-1" aria-hidden="true"></i> in Safari.</div>
          <div class="mt-1">2. Choose <strong>Add to Home Screen</strong>.</div>
        </div>
        <button type="button" class="btn btn-accent w-100 fw-semibold" @click="store.dismissInstallBanner">
          Got it
        </button>
      </div>
    </div>
  </dialog>
</template>

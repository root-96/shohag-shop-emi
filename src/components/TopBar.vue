<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <header class="topbar py-2">
    <div class="container-lg d-flex align-items-center justify-content-between gap-2">
      <div class="d-flex align-items-center gap-2 min-w-0 flex-grow-1">
        <span class="brand-badge" aria-hidden="true"><i class="bi bi-journal-check"></i></span>
        <div class="min-w-0">
          <h1 class="h6 fw-bold lh-sm mb-0 text-truncate" translate="no">{{ store.settings.shopName || store.DEFAULT_SHOP_NAME }}</h1>
          <div class="small lh-1 d-none d-sm-block" style="color: var(--ink-muted);">Customer due tracker</div>
        </div>
      </div>

      <div class="d-flex align-items-center gap-1 gap-sm-2 flex-shrink-0">
        <span class="badge" :class="store.isOnline.value ? 'badge-subtle border' : 'text-bg-warning'" :title="store.isOnline.value ? 'Online' : 'Offline'">
          <i class="bi" :class="store.isOnline.value ? 'bi-wifi text-success' : 'bi-wifi-off'" aria-hidden="true"></i>
          <span class="d-none d-sm-inline ms-1">{{ store.isOnline.value ? 'Online' : 'Offline' }}</span>
        </span>

        <button v-if="store.canInstall.value" type="button" class="btn btn-sm btn-accent" aria-label="Install app" title="Install app" @click="store.triggerInstall">
          <i class="bi bi-phone" aria-hidden="true"></i>
          <span class="d-none d-sm-inline ms-1">Install</span>
        </button>

        <button
          type="button"
          class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1 gap-sm-2"
          :aria-label="'Sync mode: ' + store.modeLabel.value"
          :title="'Mode: ' + store.modeLabel.value"
          @click="store.openSyncDialog"
        >
          <span class="mode-dot" :class="store.modeDotClass.value" aria-hidden="true"></span>
          <span class="d-none d-sm-inline">{{ store.modeLabel.value }}</span>
        </button>

        <button
          type="button"
          class="btn btn-sm btn-outline-secondary"
          :aria-label="store.resolvedTheme.value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
          :title="store.resolvedTheme.value === 'dark' ? 'Light mode' : 'Dark mode'"
          @click="store.toggleTheme"
        >
          <i class="bi" :class="store.resolvedTheme.value === 'dark' ? 'bi-sun-fill text-warning' : 'bi-moon-fill'" aria-hidden="true"></i>
        </button>

        <button
          v-if="store.appMode.value === 'live' && store.settings.sheetUrl"
          type="button"
          class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
          :disabled="store.syncState.syncing"
          aria-label="Sync with Google Sheets"
          title="Sync with Google Sheets"
          @click="store.syncNow(true)"
        >
          <i class="bi bi-arrow-repeat" :class="{ 'spin-icon': store.syncState.syncing }" aria-hidden="true"></i>
        </button>

        <button
          type="button"
          class="btn btn-sm btn-outline-secondary"
          aria-label="Lock app"
          title="Lock app"
          @click="store.lockNow"
        >
          <i class="bi bi-lock" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  </header>
</template>

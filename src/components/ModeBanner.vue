<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <div v-if="store.isLocalDev && store.appMode.value === 'demo'" class="mode-banner mode-banner-demo mb-3">
    <div>
      <strong>Test Data mode</strong> — sample records stay on this device and do not touch your Google Sheet.
    </div>
    <div class="d-flex gap-2">
      <button type="button" class="btn btn-sm mode-banner-btn py-0 px-2" @click="store.resetDemoData">Reset Test Data</button>
      <button type="button" class="btn btn-sm btn-accent py-0 px-2" @click="store.openSyncDialog">Switch to Live Sync</button>
    </div>
  </div>

  <div v-else-if="!store.settings.sheetUrl" class="mode-banner mode-banner-setup mb-3">
    <div>
      <strong>Live Sync mode</strong> — connect your Google Sheet Web App URL to sync across phone and desktop.
    </div>
    <button type="button" class="btn btn-sm btn-accent py-0 px-2" @click="store.openSyncDialog">Connect Google Sheet</button>
  </div>

  <div v-if="store.appMode.value === 'live' && (!store.isOnline.value || store.syncState.lastError)" class="mode-banner mode-banner-demo mb-3">
    <div>
      <strong>{{ !store.isOnline.value ? 'Offline' : 'Live Sync issue' }}</strong> —
      {{ !store.isOnline.value ? 'Internet connection is required to load or save Google Sheet data.' : store.syncState.lastError }}
    </div>
    <button
      type="button"
      class="btn btn-sm btn-accent py-0 px-2"
      :disabled="store.syncState.syncing || !store.isOnline.value"
      @click="store.syncNow(true)"
    >
      Retry
    </button>
  </div>
</template>

<script setup>
import { useAppStore } from '../../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <dialog
    id="syncDialog"
    :ref="(el) => (store.dialogRefs.sync = el)"
    class="native-dialog"
    closedby="any"
    aria-labelledby="syncDialogTitle"
  >
    <div class="dialog-header p-3 border-bottom d-flex align-items-center justify-content-between gap-2">
      <div class="d-flex align-items-center gap-2">
        <h2 id="syncDialogTitle" class="h5 mb-0 fw-bold">{{ store.isLocalDev ? 'Mode & Google Sheet Sync' : 'Google Sheet Sync' }}</h2>
        <span class="badge badge-subtle border num">{{ store.APP_VERSION }}</span>
      </div>
      <button type="button" class="btn-close" aria-label="Close" @click="store.closeDialog('sync')"></button>
    </div>

    <div class="dialog-body">
      <div v-if="store.isLocalDev" class="mb-3">
        <div class="small fw-semibold mb-2">Choose workspace mode</div>
        <div class="row g-2">
          <div class="col-6">
            <button
              type="button"
              class="btn w-100 text-start p-2 border"
              :class="store.appMode.value === 'demo' ? 'btn-accent' : 'btn-outline-secondary'"
              @click="store.useDemoMode"
            >
              <div class="fw-bold small">Test Data</div>
              <div class="small" style="opacity: 0.85;">Sample customers on device</div>
            </button>
          </div>
          <div class="col-6">
            <button
              type="button"
              class="btn w-100 text-start p-2 border"
              :class="store.appMode.value === 'live' ? 'btn-accent' : 'btn-outline-secondary'"
              @click="store.switchToLiveMode"
            >
              <div class="fw-bold small">Live Sync</div>
              <div class="small" style="opacity: 0.85;">Real shop + Google Sheets</div>
            </button>
          </div>
        </div>
      </div>

      <form :class="{ 'pt-3 border-top': store.isLocalDev }" @submit.prevent="store.connectAndSyncSheet">
        <h3 class="h6 fw-bold mb-2">Google Sheets Connection</h3>
        <div class="mb-2">
          <label for="syncUrlInput" class="form-label small fw-semibold mb-1">Apps Script Web App URL</label>
          <input
            id="syncUrlInput"
            v-model.trim="store.settingsDraft.sheetUrl"
            type="url"
            class="form-control form-control-sm"
            :class="{ 'input-dirty': store.isSettingsFieldDirty('sheetUrl') }"
            placeholder="https://script.google.com/macros/s/.../exec"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            required
          >
        </div>

        <div class="mb-3">
          <label for="syncPinInput" class="form-label small fw-semibold mb-1">Shop PIN (optional)</label>
          <div class="input-group input-group-sm">
            <input
              id="syncPinInput"
              v-model.trim="store.settingsDraft.sheetPin"
              :type="store.showPin.value ? 'text' : 'password'"
              class="form-control"
              :class="{ 'input-dirty': store.isSettingsFieldDirty('sheetPin') }"
              placeholder="PIN from Settings tab"
              autocomplete="off"
            >
            <button
              type="button"
              class="btn btn-outline-secondary"
              :aria-pressed="store.showPin.value"
              :aria-label="store.showPin.value ? 'Hide PIN' : 'Show PIN'"
              @click="store.showPin.value = !store.showPin.value"
            >
              <i class="bi" :class="store.showPin.value ? 'bi-eye-slash' : 'bi-eye'"></i>
            </button>
          </div>
        </div>

        <div class="d-flex flex-wrap gap-2">
          <button type="submit" class="btn btn-sm btn-accent" :disabled="store.syncState.syncing || !store.settingsDraft.sheetUrl">
            <i class="bi bi-arrow-repeat me-1"></i>Connect &amp; Sync
          </button>
          <button
            v-if="store.DEFAULT_SHEET_URL && store.settingsDraft.sheetUrl !== store.DEFAULT_SHEET_URL"
            type="button"
            class="btn btn-sm btn-outline-secondary"
            :disabled="store.syncState.syncing"
            @click="store.useDefaultSheet"
          >
            Use Default Sheet
          </button>
          <button v-if="store.settings.sheetUrl" type="button" class="btn btn-sm btn-outline-danger ms-auto" @click="store.disconnectSheet">
            Disconnect
          </button>
        </div>
      </form>

      <div v-if="store.syncState.lastError" class="field-error mt-2">{{ store.syncState.lastError }}</div>
      <div v-else-if="store.syncState.lastSyncedAt" class="small mt-2" style="color: var(--ink-muted);">
        Last synced: {{ store.syncState.lastSyncedAt }}
      </div>

      <div class="mt-3 pt-2 border-top small" style="color: var(--ink-muted);">
        <div class="d-flex justify-content-between align-items-center">
          <span class="num">Version <strong>{{ store.APP_VERSION }}</strong> · {{ store.APP_RELEASE_DATE }}</span>
          <button v-if="store.isLocalDev && store.appMode.value === 'demo'" type="button" class="btn btn-sm btn-link p-0 text-decoration-none" @click="store.resetDemoData">
            Reset Test Data
          </button>
        </div>
        <div v-if="store.canInstall.value" class="mt-2">
          <button type="button" class="btn btn-sm btn-outline-primary w-100 fw-semibold" @click="store.triggerInstall">
            <i class="bi bi-phone me-1"></i>Install Android / Desktop App
          </button>
        </div>
      </div>
    </div>
  </dialog>
</template>

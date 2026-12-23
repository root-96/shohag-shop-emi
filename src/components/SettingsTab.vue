<script setup>
import { useTemplateRef } from 'vue'
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
const importFileRef = useTemplateRef('importFileRef')
const themeOptions = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' }
]
</script>

<template>
  <section role="tabpanel" aria-labelledby="tab-settings">
    <div class="row g-3">
      <div class="col-12 col-md-6">
        <div class="ledger-card p-3 h-100">
          <h2 class="h6 fw-bold mb-3"><i class="bi bi-shop me-2" aria-hidden="true"></i>Shop Preferences</h2>
          <div class="row g-2 mb-3">
            <div class="col-7">
              <label for="prefShopName" class="form-label small fw-semibold mb-1">Shop name</label>
              <input id="prefShopName" v-model="store.settingsDraft.shopName" type="text" class="form-control" :class="{ 'input-dirty': store.isSettingsFieldDirty('shopName') }">
            </div>
            <div class="col-5">
              <label for="prefDefaultLmonth" class="form-label small fw-semibold mb-1">Default last %</label>
              <input id="prefDefaultLmonth" v-model.number="store.settingsDraft.defaultLmonthPct" type="number" min="0" max="100" class="form-control tabular" :class="{ 'input-dirty': store.isSettingsFieldDirty('defaultLmonthPct'), 'input-zero': store.isZeroValue(store.settingsDraft.defaultLmonthPct) }">
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-accent mb-3" :disabled="store.saving.value" @click="store.saveShopPreferences">
            {{ store.saving.value ? 'Saving...' : 'Save shop settings' }}
          </button>

          <div class="pt-3 border-top">
            <fieldset>
              <legend class="form-label small fw-semibold mb-1">
                Appearance <span style="color: var(--ink-muted); font-weight: 400;">(System: {{ store.systemTheme.value === 'dark' ? 'Dark' : 'Light' }})</span>
              </legend>
              <div class="radio-pill-group">
                <div v-for="opt in themeOptions" :key="opt.value">
                  <input
                    :id="'prefTheme_' + opt.value"
                    v-model="store.themeMode.value"
                    type="radio"
                    name="prefThemeMode"
                    :value="opt.value"
                    class="radio-pill-input"
                    @change="store.applyThemeChoice(opt.value)"
                  >
                  <label :for="'prefTheme_' + opt.value" class="radio-pill-label">{{ opt.label }}</label>
                </div>
              </div>
            </fieldset>
          </div>

          <div class="pt-3 mt-3 border-top">
            <fieldset>
              <legend class="form-label small fw-semibold mb-1">Receipt &amp; Reminder Language</legend>
              <div class="radio-pill-group">
                <div v-for="opt in store.langOptions" :key="opt.value">
                  <input
                    :id="'prefLang_' + opt.value"
                    :checked="store.lang.value === opt.value"
                    type="radio"
                    name="prefLang"
                    :value="opt.value"
                    class="radio-pill-input"
                    @change="store.setLang(opt.value)"
                  >
                  <label :for="'prefLang_' + opt.value" class="radio-pill-label">{{ opt.label }}</label>
                </div>
              </div>
            </fieldset>
          </div>
        </div>
      </div>

      <div class="col-12 col-md-6">
        <div class="ledger-card p-3 h-100">
          <h2 class="h6 fw-bold mb-3">
            <i class="bi bi-cloud-check me-2" aria-hidden="true"></i>{{ store.isLocalDev ? 'Mode, Sync & Backup' : 'Sync & Backup' }}
          </h2>
          <div class="p-3 rounded-3 mb-3" style="background: var(--surface-subtle); border: 1px solid var(--line);">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <span class="small fw-semibold">Active mode</span>
              <span class="badge badge-subtle border d-inline-flex align-items-center gap-1">
                <span class="mode-dot" :class="store.modeDotClass.value" aria-hidden="true"></span>
                {{ store.modeLabel.value }}
              </span>
            </div>
            <div class="small" style="color: var(--ink-muted);">
              <template v-if="store.isLocalDev && store.appMode.value === 'demo'">Using isolated sample records on this device.</template>
              <template v-else-if="store.settings.sheetUrl">
                Always loaded live from Google Sheet.<template v-if="store.syncState.lastSyncedAt"> Last synced: {{ store.syncState.lastSyncedAt }}.</template>
              </template>
              <template v-else>Live Sync active, Google Sheet URL not set yet.</template>
            </div>
            <button type="button" class="btn btn-sm btn-accent mt-2" @click="store.openSyncDialog">
              {{ store.isLocalDev ? 'Manage Mode & Google Sheet Sync' : 'Manage Google Sheet Sync' }}
            </button>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm btn-outline-secondary" @click="store.exportJsonBackup">
              <i class="bi bi-download me-1"></i>Export {{ store.modeLabel.value }} JSON
            </button>
            <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="store.saving.value" @click="importFileRef?.click()">
              <i class="bi bi-upload me-1"></i>Import JSON
            </button>
            <input ref="importFileRef" type="file" accept="application/json,.json" class="visually-hidden" @change="store.importJsonBackup">

            <button v-if="store.isLocalDev && store.appMode.value === 'demo'" type="button" class="btn btn-sm btn-outline-warning ms-auto" @click="store.resetDemoData">
              Reset Test Data
            </button>
          </div>
        </div>
      </div>

      <div class="col-12">
        <div class="ledger-card p-3">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <h2 class="h6 fw-bold mb-0"><i class="bi bi-key me-2" aria-hidden="true"></i>Security &amp; App PIN</h2>
            <div class="d-flex align-items-center gap-2">
              <span class="badge badge-subtle border tabular">{{ store.pinStatusText.value }}</span>
              <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" @click="store.lockNow">
                <i class="bi bi-lock me-1" aria-hidden="true"></i>Lock now
              </button>
            </div>
          </div>
          <form class="row g-2 align-items-center" @submit.prevent="store.updateAppPin">
            <div class="col-7 col-sm-4 col-md-3">
              <label for="newAppPinInput" class="visually-hidden">New PIN</label>
              <input
                id="newAppPinInput"
                v-model.trim="store.newAppPin.value"
                name="new-pin"
                type="password"
                inputmode="numeric"
                maxlength="8"
                pattern="\d{4,8}"
                autocomplete="new-password"
                enterkeyhint="done"
                spellcheck="false"
                autocapitalize="none"
                class="form-control form-control-sm tabular"
                :class="{ 'input-dirty': Boolean(store.newAppPin.value) }"
                placeholder="New 4-8 digit PIN"
                required
              >
            </div>
            <div class="col-5 col-sm-3 col-md-2">
              <button type="submit" class="btn btn-sm btn-outline-secondary w-100" :disabled="store.pinSaving.value">
                {{ store.pinSaving.value ? 'Saving...' : 'Update PIN' }}
              </button>
            </div>
            <div class="col-12 col-sm-5 col-md-7 small" style="color: var(--ink-muted);">
              Unlocks the app once per day and is saved in your Google Sheet's Settings tab.
            </div>
          </form>
        </div>
      </div>
    </div>
  </section>
</template>

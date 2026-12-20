<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <main class="pin-gate d-flex align-items-center justify-content-center min-vh-100 p-3">
    <div class="ledger-card p-4 w-100" style="max-width: 360px;">
      <div class="text-center mb-3">
        <span class="pin-badge mb-2" aria-hidden="true"><i class="bi bi-lock-fill fs-4"></i></span>
        <h1 class="h5 fw-bold mb-1">{{ store.settings.shopName || store.DEFAULT_SHOP_NAME }}</h1>
        <p id="pinLoginHint" class="small mb-0" style="color: var(--ink-muted);">Enter PIN to unlock</p>
      </div>

      <form @submit.prevent="store.unlockWithPin">
        <label for="pinLoginInput" class="visually-hidden">PIN</label>
        <div class="input-group input-group-lg mb-2">
          <input
            id="pinLoginInput"
            v-model.trim="store.pinInput.value"
            name="pin"
            :type="store.showLoginPin.value ? 'text' : 'password'"
            inputmode="numeric"
            maxlength="8"
            autocomplete="current-password"
            enterkeyhint="go"
            spellcheck="false"
            autocapitalize="none"
            required
            :aria-invalid="store.pinError.value ? 'true' : null"
            :aria-describedby="store.pinError.value ? 'pinLoginErr' : 'pinLoginHint'"
            class="form-control text-center tabular fw-bold pin-input"
            placeholder="••••"
            autofocus
          >
          <button
            type="button"
            class="btn btn-outline-secondary"
            :aria-pressed="store.showLoginPin.value"
            :aria-label="store.showLoginPin.value ? 'Hide PIN' : 'Show PIN'"
            @click="store.showLoginPin.value = !store.showLoginPin.value"
          >
            <i class="bi" :class="store.showLoginPin.value ? 'bi-eye-slash' : 'bi-eye'" aria-hidden="true"></i>
          </button>
        </div>
        <div v-if="store.pinError.value" id="pinLoginErr" role="alert" aria-live="assertive" class="alert alert-danger py-2 small text-center mb-2">
          {{ store.pinError.value }}
        </div>
        <button type="submit" class="btn btn-accent btn-lg w-100 fw-semibold" :disabled="store.pinChecking.value">
          <i class="bi me-2" :class="store.pinChecking.value ? 'bi-arrow-repeat spin-icon' : 'bi-unlock-fill'" aria-hidden="true"></i>
          {{ store.pinChecking.value ? 'Verifying...' : 'Unlock' }}
        </button>
      </form>

      <div v-if="store.isLocalDev && store.appMode.value === 'demo'" class="small text-center mt-2" style="color: var(--ink-muted);">
        Test Data PIN: 1234
      </div>

      <div class="d-flex justify-content-between align-items-center mt-3 pt-2 border-top small" style="color: var(--ink-muted);">
        <span><i class="bi bi-shield-lock me-1" aria-hidden="true"></i>{{ store.modeLabel.value }}</span>
        <div class="d-flex align-items-center gap-2">
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary py-0 px-2"
            :aria-label="store.resolvedTheme.value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
            :title="store.resolvedTheme.value === 'dark' ? 'Light mode' : 'Dark mode'"
            @click="store.toggleTheme"
          >
            <i class="bi" :class="store.resolvedTheme.value === 'dark' ? 'bi-sun-fill text-warning' : 'bi-moon-fill'" aria-hidden="true"></i>
          </button>
          <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" @click="store.openSyncDialog">
            {{ store.isLocalDev ? 'Mode & Sync' : 'Google Sheet Sync' }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

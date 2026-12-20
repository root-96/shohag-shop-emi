<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <div
    :ref="(el) => (store.toastElRef.value = el)"
    popover="manual"
    role="status"
    aria-live="polite"
    class="app-toast"
    :class="['toast-' + store.toast.type, { 'toast-open': store.toast.visible }]"
  >
    <div class="d-flex align-items-center justify-content-between gap-3">
      <span>{{ store.toast.message }}</span>
      <button
        v-if="store.toast.receiptCustomerId"
        type="button"
        class="btn btn-sm btn-accent py-0 px-2"
        @click="store.openToastReceipt"
      >
        Receipt
      </button>
    </div>
  </div>
</template>

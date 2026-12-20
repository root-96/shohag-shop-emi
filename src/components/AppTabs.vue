<script setup>
import { useAppStore } from '../composables/useAppStore.js'

const store = useAppStore()
</script>

<template>
  <div role="tablist" aria-label="Tracker sections" class="nav nav-pills nav-fill gap-1 mb-3 tabs-bar">
    <button
      v-for="(t, idx) in store.tabs"
      :id="'tab-' + t.id"
      :key="t.id"
      type="button"
      role="tab"
      :aria-selected="store.activeTab.value === t.id"
      :tabindex="store.activeTab.value === t.id ? 0 : -1"
      class="nav-link text-nowrap"
      @click="store.activeTab.value = t.id"
      @keydown="store.onTabKeydown($event, idx)"
    >
      <i :class="t.icon" class="me-1" aria-hidden="true"></i>
      <span>{{ t.label }}</span>
      <span
        v-if="t.id === 'alerts' && (store.metrics.value.overdueCount + store.metrics.value.dueSoonCount) > 0"
        class="badge text-bg-danger ms-1 tabular"
      >
        {{ store.metrics.value.overdueCount + store.metrics.value.dueSoonCount }}
      </span>
    </button>
  </div>
</template>

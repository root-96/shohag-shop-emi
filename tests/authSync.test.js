import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick, ref } from 'vue'
import { createAuthSyncStore } from '../src/composables/useAuthSync.js'
import { addMonthsIso } from '../src/utils/date.js'

function makeAuthHarness(initialToday = '2026-12-23') {
  const today = ref(initialToday)
  const isOnline = ref(true)
  const closedDialogs = []
  const toasts = []

  const store = createAuthSyncStore({
    today,
    isOnline,
    dialogRefs: { sync: { showModal: () => {}, open: false, close: () => {} } },
    closeDialog: (name) => closedDialogs.push(name),
    showToast: (msg, type) => toasts.push({ msg, type }),
    onAfterUnlock: () => {}
  })

  return { store, today, closedDialogs, toasts }
}

describe('Auth & PIN session lifecycle (demo mode)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('unlocks demo daily PIN for today only and master PIN for 1 month', async () => {
    const { store } = makeAuthHarness('2026-12-23')
    store.useDemoMode()
    expect(store.isUnlocked.value).toBe(false)

    store.pinInput.value = '1234'
    await store.unlockWithPin()
    expect(store.isUnlocked.value).toBe(true)
    expect(store.pinExpiresOn.value).toBe('2026-12-23')
    expect(store.pinTier.value).toBe('daily')

    store.lockNow()
    expect(store.isUnlocked.value).toBe(false)

    store.pinInput.value = '9999'
    await store.unlockWithPin()
    expect(store.isUnlocked.value).toBe(true)
    expect(store.pinExpiresOn.value).toBe(addMonthsIso('2026-12-23', 1))
    expect(store.pinTier.value).toBe('master')
  })

  it('closes data dialogs when today rolls past pinExpiresOn at midnight', async () => {
    const { store, today, closedDialogs } = makeAuthHarness('2026-12-23')
    store.useDemoMode()
    store.pinInput.value = '1234'
    await store.unlockWithPin()
    expect(store.isUnlocked.value).toBe(true)
    closedDialogs.length = 0

    today.value = '2026-12-24'
    await nextTick()

    expect(store.isUnlocked.value).toBe(false)
    expect(closedDialogs).toEqual(['detail', 'customer', 'payment', 'receipt', 'install'])
  })

  it('tracks settingsDraft dirty state and clears after saveShopPreferences', async () => {
    const { store } = makeAuthHarness('2026-12-23')
    store.useDemoMode()
    expect(store.isSettingsFieldDirty('shopName')).toBe(false)
    expect(store.isSettingsFieldDirty('defaultLmonthPct')).toBe(false)

    store.settingsDraft.shopName = 'Updated Shop'
    store.settingsDraft.defaultLmonthPct = 50
    expect(store.isSettingsFieldDirty('shopName')).toBe(true)
    expect(store.isSettingsFieldDirty('defaultLmonthPct')).toBe(true)

    await store.saveShopPreferences()
    expect(store.isSettingsFieldDirty('shopName')).toBe(false)
    expect(store.isSettingsFieldDirty('defaultLmonthPct')).toBe(false)
  })
})

export const DEFAULT_SHOP_NAME = 'বিসমিল্লাহ টেলিকম'
export const APP_VERSION = 'v2.3.0'
export const APP_RELEASE_DATE = '20/12/2026'
export const DEFAULT_SHEET_URL =
  'https://script.google.com/macros/s/AKfycbxaKWKI9L3ZMWthUbEU9442ZjP3uO9zZVFnWTBF93QZ37Y7587YEUFvw95UXDVYU-cSpQ/exec'

export const IS_LOCAL_HOST = (() => {
  try {
    const h = String((typeof window !== 'undefined' && window.location?.hostname) || '').toLowerCase()
    const proto = String((typeof window !== 'undefined' && window.location?.protocol) || '').toLowerCase()
    return (
      proto === 'file:' ||
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h === '[::1]' ||
      h.endsWith('.local')
    )
  } catch {
    return false
  }
})()

export const STORAGE_KEYS = {
  MODE: 'shohag_due_mode_v2',
  DEMO_CUSTOMERS: 'shohag_due_demo_customers_v2',
  DEMO_PAYMENTS: 'shohag_due_demo_payments_v2',
  LIVE_CUSTOMERS: 'shohag_due_live_customers_v2',
  LIVE_PAYMENTS: 'shohag_due_live_payments_v2',
  LIVE_QUEUE: 'shohag_due_live_queue_v2',
  SETTINGS: 'shohag_due_settings_v1',
  MOBILE_VIEW: 'shohag_due_mobile_view',
  THEME: 'shohag_due_theme',
  LANG: 'shohag_due_lang',
  INSTALL_SEEN: 'shohag_due_install_prompt_seen',
  PIN_VERIFIED_DATE: 'shohag_due_pin_verified_date',
  PIN_EXPIRES_ON: 'shohag_due_pin_expires_on',
  PIN_TIER: 'shohag_due_pin_tier',
  VERIFIED_PIN: 'shohag_due_verified_pin',
  DEMO_APP_PIN: 'shohag_due_demo_app_pin'
}

export const TABS = [
  { id: 'customers', label: 'Customers', icon: 'bi bi-people' },
  { id: 'alerts', label: 'Alerts', icon: 'bi bi-exclamation-circle' },
  { id: 'payments', label: 'Payments', icon: 'bi bi-cash-stack' },
  { id: 'stats', label: 'Stats', icon: 'bi bi-bar-chart-line' },
  { id: 'settings', label: 'Settings', icon: 'bi bi-sliders' }
]

export const STATS_DATE_PRESETS = [
  { id: 'all', label: 'All time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'this_year', label: 'This year' },
  { id: 'custom', label: 'Custom' }
]

export const STATS_SUB_TABS = [
  { id: 'overview', label: 'Overview', icon: 'bi bi-speedometer2' },
  { id: 'profit', label: 'Profit', icon: 'bi bi-graph-up-arrow' },
  { id: 'cashflow', label: 'Cashflow', icon: 'bi bi-bar-chart-line' },
  { id: 'risk', label: 'Risk', icon: 'bi bi-shield-exclamation' }
]

export function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

export function safeReadStr(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

export function safeWriteStr(key, val) {
  try {
    if (val) localStorage.setItem(key, String(val))
    else localStorage.removeItem(key)
  } catch {}
}

export function formatTaka(amount) {
  const n = Math.round(Number(amount) || 0)
  return n.toLocaleString('en-IN')
}

export function formatCompactTaka(amount) {
  const n = Math.round(Number(amount) || 0)
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs >= 10000000) return `${sign}${(abs / 10000000).toFixed(abs >= 100000000 ? 0 : 1)}Cr`
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(abs >= 1000000 ? 0 : 1)}L`
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`
  return String(n)
}

export function parseNumInput(val) {
  const cleaned = String(val === undefined || val === null ? '' : val).replace(/[,\s৳]/g, '')
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

export function isZeroValue(val) {
  if (val === '' || val === null || val === undefined) return false
  if (typeof val === 'number') return val === 0
  const cleaned = String(val).replace(/[,\s৳]/g, '').trim()
  if (!cleaned) return false
  const n = Number(cleaned)
  return Number.isFinite(n) && n === 0
}

export function generateId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function getCustomerTotalEmiPrice(customer) {
  if (!customer) return 0
  const dp = Math.max(0, Math.round(Number(customer.downPayment) || 0))
  const due = Math.max(0, Math.round(Number(customer.totalDue) || 0))
  return dp + due
}

export function normalizeBdPhone(raw) {
  const ascii = String(raw || '').replace(/[\u09E6-\u09EF]/g, (ch) =>
    String(ch.charCodeAt(0) - 0x09e6)
  )
  const cleaned = ascii.trim().replace(/[\s\-()./]/g, '')
  if (!cleaned) return null
  let hadPlus = cleaned.charAt(0) === '+'
  let digits = cleaned.replace(/\D/g, '')
  if (digits.length < 7) return null
  if (!hadPlus && /^00\d{10,}$/.test(digits)) {
    digits = digits.slice(2)
    hadPlus = true
  }
  // 880 + 10 digits (e.g. 8801712345678 or +8801712345678)
  if (/^880\d{10}$/.test(digits)) {
    return { wa: digits, tel: `+${digits}`, display: `0${digits.slice(3)}` }
  }
  // 8800 + 10 digits (accidental extra 0 after 880)
  if (/^8800\d{10}$/.test(digits)) {
    const core14 = digits.slice(4)
    return { wa: `880${core14}`, tel: `+880${core14}`, display: `0${core14}` }
  }
  // 88 + 10 digits starting with 1 (missing 0 after 88)
  if (/^881\d{9}$/.test(digits)) {
    const core12 = digits.slice(2)
    return { wa: `880${core12}`, tel: `+880${core12}`, display: `0${core12}` }
  }
  // 0 + 10 digits = 11 digits (e.g. 01712345678, +01712345678)
  if (/^0\d{10}$/.test(digits)) {
    return { wa: `88${digits}`, tel: `+88${digits}`, display: digits }
  }
  // 10 digits without leading 0 (e.g. 1712345678 when Google Sheets strips leading 0)
  if (!hadPlus && /^\d{10}$/.test(digits)) {
    return { wa: `880${digits}`, tel: `+880${digits}`, display: `0${digits}` }
  }
  if (hadPlus) {
    return { wa: digits, tel: `+${digits}`, display: `+${digits}` }
  }
  return { wa: digits, tel: `+${digits}`, display: digits }
}

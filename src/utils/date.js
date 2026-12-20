export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

export function parseIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null
  return { year, month, day }
}

export function pad2(n) {
  return String(n).padStart(2, '0')
}

export function addDaysIso(isoDate, daysToAdd) {
  const p = parseIsoDate(isoDate)
  if (!p) return isoDate
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + daysToAdd))
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

export function addMonthsIso(isoDate, monthsToAdd) {
  const p = parseIsoDate(isoDate)
  if (!p) return isoDate
  const totalMonths = p.year * 12 + (p.month - 1) + monthsToAdd
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = (totalMonths % 12) + 1
  const clampedDay = Math.min(p.day, daysInMonth(targetYear, targetMonth))
  return `${targetYear}-${pad2(targetMonth)}-${pad2(clampedDay)}`
}

export function daysBetweenIso(fromIso, toIso) {
  const a = parseIsoDate(fromIso)
  const b = parseIsoDate(toIso)
  if (!a || !b) return 0
  const utcA = Date.UTC(a.year, a.month - 1, a.day)
  const utcB = Date.UTC(b.year, b.month - 1, b.day)
  return Math.round((utcB - utcA) / 86400000)
}

export function formatShortDate(isoDate) {
  const raw = String(isoDate || '').trim()
  const p = parseIsoDate(raw) || (/^\d{4}-\d{2}-\d{2}/.test(raw) ? parseIsoDate(raw.slice(0, 10)) : null)
  if (!p) return raw
  return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`
}

export function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

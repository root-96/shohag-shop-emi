import {
  addDaysIso,
  daysBetweenIso,
  daysInMonth,
  formatShortDate,
  pad2,
  parseIsoDate,
  todayIso
} from './date.js'

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function shiftYm(year, month, delta) {
  const total = year * 12 + (month - 1) + delta
  const y = Math.floor(total / 12)
  const m = (((total % 12) + 12) % 12) + 1
  return {
    ym: `${y}-${pad2(m)}`,
    shortLabel: MONTH_NAMES[m - 1],
    fullLabel: `${MONTH_NAMES[m - 1]} ${y}`
  }
}

export function ymToMonths(ym) {
  const parts = String(ym || '').split('-')
  if (parts.length < 2) return null
  const y = Number(parts[0])
  const m = Number(parts[1])
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null
  return y * 12 + (m - 1)
}

export function monthsToYmInfo(totalMonths) {
  const y = Math.floor(totalMonths / 12)
  const m = (((totalMonths % 12) + 12) % 12) + 1
  return {
    ym: `${y}-${pad2(m)}`,
    shortLabel: MONTH_NAMES[m - 1],
    shortWithYear: `${MONTH_NAMES[m - 1]} '${String(y).slice(-2)}`,
    fullLabel: `${MONTH_NAMES[m - 1]} ${y}`
  }
}

export function inDateRange(iso, from, to) {
  if (!from && !to) return true
  if (!iso) return false
  if (from && iso < from) return false
  if (to && iso > to) return false
  return true
}

export function resolveStatsDateRange(preset, customFrom, customTo, today) {
  const refToday = today || todayIso()
  const b = parseIsoDate(refToday) || { year: 2026, month: 12, day: 1 }
  let key = preset || 'all'
  let from = ''
  let to = ''
  let prevFrom = ''
  let prevTo = ''
  let label = 'All time'
  let days = null

  if (key === 'today') {
    from = refToday
    to = refToday
    days = 1
    prevFrom = addDaysIso(refToday, -1)
    prevTo = prevFrom
    label = 'Today'
  } else if (key === '7d') {
    from = addDaysIso(refToday, -6)
    to = refToday
    days = 7
    prevFrom = addDaysIso(refToday, -13)
    prevTo = addDaysIso(refToday, -7)
    label = 'Last 7 days'
  } else if (key === '30d') {
    from = addDaysIso(refToday, -29)
    to = refToday
    days = 30
    prevFrom = addDaysIso(refToday, -59)
    prevTo = addDaysIso(refToday, -30)
    label = 'Last 30 days'
  } else if (key === 'this_month') {
    from = `${b.year}-${pad2(b.month)}-01`
    to = refToday
    days = Math.max(1, daysBetweenIso(from, to) + 1)
    prevTo = addDaysIso(from, -1)
    prevFrom = addDaysIso(from, -days)
    label = 'This month'
  } else if (key === 'last_month') {
    const py = b.month === 1 ? b.year - 1 : b.year
    const pm = b.month === 1 ? 12 : b.month - 1
    from = `${py}-${pad2(pm)}-01`
    to = `${py}-${pad2(pm)}-${pad2(daysInMonth(py, pm))}`
    days = Math.max(1, daysBetweenIso(from, to) + 1)
    prevTo = addDaysIso(from, -1)
    prevFrom = addDaysIso(from, -days)
    label = 'Last month'
  } else if (key === 'this_year') {
    from = `${b.year}-01-01`
    to = refToday
    days = Math.max(1, daysBetweenIso(from, to) + 1)
    const prevYear = b.year - 1
    const clampedDay = Math.min(b.day, daysInMonth(prevYear, b.month))
    prevFrom = `${prevYear}-01-01`
    prevTo = `${prevYear}-${pad2(b.month)}-${pad2(clampedDay)}`
    label = 'This year'
  } else if (key === 'custom') {
    const fTrim = String(customFrom || '').trim()
    const tTrim = String(customTo || '').trim()
    from = parseIsoDate(fTrim) ? fTrim : ''
    to = parseIsoDate(tTrim) ? tTrim : ''
    if (from && to && from > to) {
      const tmp = from
      from = to
      to = tmp
    }
    if (from && to) {
      days = Math.max(1, daysBetweenIso(from, to) + 1)
      prevTo = addDaysIso(from, -1)
      prevFrom = addDaysIso(from, -days)
      label = `${formatShortDate(from)} – ${formatShortDate(to)}`
    } else if (from) {
      label = `From ${formatShortDate(from)}`
    } else if (to) {
      label = `Up to ${formatShortDate(to)}`
    } else {
      label = 'All time'
    }
  } else {
    key = 'all'
  }

  return {
    preset: key,
    from,
    to,
    label,
    days,
    prevFrom,
    prevTo,
    isBounded: Boolean(from || to)
  }
}

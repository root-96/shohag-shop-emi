import { addDaysIso, addMonthsIso, daysBetweenIso, todayIso } from './date.js'

export function buildInstallmentSchedule(opts) {
  const firstDueDate = opts.firstDueDate || todayIso()

  if (Array.isArray(opts.customSchedule) && opts.customSchedule.length > 0) {
    const len = opts.customSchedule.length
    return opts.customSchedule.map((row, idx) => {
      const hasObj = row && typeof row === 'object'
      const rawAmt = hasObj ? row.expected : row
      const rowDate = hasObj && row.dueDate ? row.dueDate : addMonthsIso(firstDueDate, idx)
      return {
        index: idx + 1,
        dueDate: rowDate,
        expected: Math.max(0, Math.round(Number(rawAmt) || 0)),
        isLast: idx === len - 1
      }
    })
  }

  const totalDue = Math.max(0, Math.round(Number(opts.totalDue) || 0))
  const months = Math.max(1, Math.round(Number(opts.months) || 1))
  const explicitTypical = Math.round(Number(opts.typicalEmi) || 0)
  const explicitLast = Math.round(Number(opts.lastEmi) || 0)
  let typical
  let last

  if (
    opts.typicalEmi !== undefined &&
    opts.lastEmi !== undefined &&
    explicitTypical >= 0 &&
    explicitLast >= 0 &&
    explicitTypical * (months - 1) + explicitLast === totalDue
  ) {
    typical = explicitTypical
    last = explicitLast
  } else {
    const lmonthPct =
      opts.lmonthPct === undefined || opts.lmonthPct === null ? 75 : Number(opts.lmonthPct)
    const lmonth = Math.min(100, Math.max(0, Number.isFinite(lmonthPct) ? lmonthPct : 75)) / 100
    if (months === 1) {
      typical = totalDue
      last = totalDue
    } else {
      const denom = months - 1 + lmonth
      typical = denom > 0 ? Math.round(totalDue / denom) : 0
      last = Math.max(0, totalDue - typical * (months - 1))
    }
  }

  const schedule = []
  for (let i = 0; i < months; i++) {
    const isLast = i === months - 1
    schedule.push({
      index: i + 1,
      dueDate: addMonthsIso(firstDueDate, i),
      expected: isLast ? last : typical,
      isLast
    })
  }
  return schedule
}

export function computeCustomerLedger(customer, allPayments, today) {
  const refToday = today || todayIso()
  const hasCustomSchedule = Array.isArray(customer.customSchedule) && customer.customSchedule.length > 0
  const customSum = hasCustomSchedule
    ? customer.customSchedule.reduce((s, r) => {
        const val = r && typeof r === 'object' ? r.expected : r
        return s + Math.max(0, Math.round(Number(val) || 0))
      }, 0)
    : 0
  const totalDue =
    hasCustomSchedule && (!customer.totalDue || Number(customer.totalDue) !== customSum)
      ? customSum
      : Math.max(0, Math.round(Number(customer.totalDue) || 0))

  const payments = (allPayments || [])
    .filter((p) => p && p.customerId === customer.id)
    .slice()
    .sort((a, b) => {
      if (a.paymentDate !== b.paymentDate) return a.paymentDate < b.paymentDate ? -1 : 1
      return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1
    })

  let totalPaid = 0
  for (let i = 0; i < payments.length; i++) {
    totalPaid += Math.max(0, Math.round(Number(payments[i].amount) || 0))
  }

  const remainingDue = Math.max(0, totalDue - totalPaid)
  const overpaid = Math.max(0, totalPaid - totalDue)

  const rawSchedule = buildInstallmentSchedule({
    totalDue,
    months: customer.months,
    firstDueDate: customer.firstDueDate || customer.saleDate || refToday,
    typicalEmi: customer.typicalEmi,
    lastEmi: customer.lastEmi,
    lmonthPct: customer.lmonthPct,
    customSchedule: customer.customSchedule
  })

  let pool = totalPaid
  const schedule = []
  let overdueAmount = 0
  let dueTodayAmount = 0
  let firstOverdue = null
  let nextDue = null

  for (let j = 0; j < rawSchedule.length; j++) {
    const item = rawSchedule[j]
    const paidHere = Math.min(item.expected, pool)
    pool = Math.max(0, pool - paidHere)
    const dueHere = Math.max(0, item.expected - paidHere)
    const state = dueHere === 0 ? 'paid' : paidHere > 0 ? 'partial' : 'unpaid'
    const daysDiff = daysBetweenIso(refToday, item.dueDate)
    const isOverdue = dueHere > 0 && item.dueDate < refToday
    const isDueToday = dueHere > 0 && item.dueDate === refToday
    const isDueSoon = dueHere > 0 && item.dueDate > refToday && daysDiff <= 7

    if (isOverdue) {
      overdueAmount += dueHere
      if (!firstOverdue) firstOverdue = { dueDate: item.dueDate, due: dueHere }
    }
    if (isDueToday) {
      dueTodayAmount += dueHere
    }

    const row = {
      index: item.index,
      dueDate: item.dueDate,
      expected: item.expected,
      isLast: item.isLast,
      paid: paidHere,
      due: dueHere,
      state,
      daysDiff,
      isOverdue,
      isDueToday,
      isDueSoon
    }
    schedule.push(row)
    if (!nextDue && dueHere > 0) {
      nextDue = row
    }
  }

  const dueTillToday = overdueAmount + dueTodayAmount
  const overdueDays = firstOverdue ? daysBetweenIso(firstOverdue.dueDate, refToday) : 0
  const progressPct = totalDue > 0 ? Math.min(100, Math.round((totalPaid / totalDue) * 100)) : 100

  let statusCategory = 'upcoming'
  if (remainingDue === 0) {
    statusCategory = 'paid'
  } else if (overdueAmount > 0) {
    statusCategory = 'overdue'
  } else if (nextDue && (nextDue.isDueToday || nextDue.isDueSoon)) {
    statusCategory = 'due_soon'
  }

  const suggestedAmount = dueTillToday > 0 ? dueTillToday : nextDue ? nextDue.due : 0
  const lastPayment = payments.length ? payments[payments.length - 1] : null

  return {
    customer,
    payments,
    paymentsDesc: payments.slice().reverse(),
    totalPaid,
    remainingDue,
    overpaid,
    schedule,
    overdueAmount,
    dueTodayAmount,
    dueTillToday,
    overdueDays,
    nextDue,
    progressPct,
    statusCategory,
    suggestedAmount,
    lastPayment
  }
}

export function matchesCustomerFilter(item, filterKey, refToday) {
  const key = filterKey || 'all'
  if (key === 'all') return true
  if (key === 'active') return item.remainingDue > 0
  if (key === 'overdue') return item.statusCategory === 'overdue'
  if (key === 'due_soon') return item.statusCategory === 'due_soon'
  if (key === 'paid') return item.statusCategory === 'paid'
  if (key === 'missing_buying') return !(Number(item.customer?.buyingPrice) > 0)
  if (item.remainingDue <= 0) return false

  const t = refToday || todayIso()
  const sched = Array.isArray(item.schedule) ? item.schedule : []
  if (key === 'due_today') {
    return sched.some((r) => r.due > 0 && r.dueDate === t)
  }
  if (key === 'due_week') {
    const weekEnd = addDaysIso(t, 6)
    return sched.some((r) => r.due > 0 && r.dueDate >= t && r.dueDate <= weekEnd)
  }
  if (key === 'due_month') {
    const thisYm = t.slice(0, 7)
    return sched.some((r) => r.due > 0 && String(r.dueDate || '').slice(0, 7) === thisYm)
  }
  return true
}

export function computeDashboardMetrics(ledgers, allPayments, today) {
  const refToday = today || todayIso()
  const thisMonth = refToday.slice(0, 7)
  let totalRemainingDue = 0
  let totalFinanced = 0
  let totalCollected = 0
  let overdueCount = 0
  let overdueTotal = 0
  let dueSoonCount = 0
  let dueSoonTotal = 0
  let activeCount = 0
  let paidCount = 0

  for (let i = 0; i < ledgers.length; i++) {
    const l = ledgers[i]
    totalRemainingDue += l.remainingDue
    totalFinanced += Math.max(0, Math.round(Number(l.customer.totalDue) || 0))
    totalCollected += l.totalPaid
    if (l.statusCategory === 'paid') paidCount++
    else activeCount++
    if (l.statusCategory === 'overdue') {
      overdueCount++
      overdueTotal += l.overdueAmount
    } else if (l.statusCategory === 'due_soon') {
      dueSoonCount++
      dueSoonTotal += l.nextDue ? l.nextDue.due : 0
    }
  }

  let collectedToday = 0
  let collectedThisMonth = 0
  const payments = allPayments || []
  for (let j = 0; j < payments.length; j++) {
    const p = payments[j]
    const amt = Math.max(0, Math.round(Number(p.amount) || 0))
    if (p.paymentDate === refToday) collectedToday += amt
    if (String(p.paymentDate || '').slice(0, 7) === thisMonth) collectedThisMonth += amt
  }

  return {
    totalRemainingDue,
    totalFinanced,
    totalCollected,
    collectedToday,
    collectedThisMonth,
    overdueCount,
    overdueTotal,
    dueSoonCount,
    dueSoonTotal,
    activeCount,
    paidCount
  }
}

export function statusBadgeClass(item) {
  if (item.statusCategory === 'paid') return 'status-paid'
  if (item.statusCategory === 'overdue') return 'status-overdue'
  if (item.nextDue?.isDueToday) return 'status-today'
  if (item.statusCategory === 'due_soon') return 'status-soon'
  return 'status-upcoming'
}

export function statusBadgeText(item) {
  if (item.statusCategory === 'paid') return 'Paid off'
  if (item.statusCategory === 'overdue') return `Overdue ${item.overdueDays}d`
  if (item.nextDue?.isDueToday) return 'Due today'
  if (item.nextDue?.isDueSoon) return `Due in ${item.nextDue.daysDiff}d`
  return 'On track'
}

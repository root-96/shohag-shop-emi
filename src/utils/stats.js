import {
  addDaysIso,
  addMonthsIso,
  daysBetweenIso,
  daysInMonth,
  formatShortDate,
  pad2,
  parseIsoDate,
  todayIso
} from './date.js'

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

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

export function computeBusinessStats(ledgers, allPayments, today, rangeOpts) {
  const refToday = today || todayIso()
  const opts = rangeOpts || {}
  const dateRange = resolveStatsDateRange(opts.preset, opts.from, opts.to, refToday)
  const baseDate = parseIsoDate(refToday) || { year: 2026, month: 12, day: 1 }
  const chartAnchorIso = dateRange.to || refToday
  const chartDate = parseIsoDate(chartAnchorIso) || baseDate

  function shiftYm(year, month, delta) {
    const total = year * 12 + (month - 1) + delta
    const y = Math.floor(total / 12)
    const m = (((total % 12) + 12) % 12) + 1
    return {
      ym: `${y}-${pad2(m)}`,
      shortLabel: MONTH_NAMES[m - 1],
      fullLabel: `${MONTH_NAMES[m - 1]} ${y}`
    }
  }

  function ymToMonths(ym) {
    const parts = String(ym || '').split('-')
    if (parts.length < 2) return null
    const y = Number(parts[0])
    const m = Number(parts[1])
    if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null
    return y * 12 + (m - 1)
  }

  function monthsToYmInfo(totalMonths) {
    const y = Math.floor(totalMonths / 12)
    const m = (((totalMonths % 12) + 12) % 12) + 1
    return {
      ym: `${y}-${pad2(m)}`,
      shortLabel: MONTH_NAMES[m - 1],
      shortWithYear: `${MONTH_NAMES[m - 1]} '${String(y).slice(-2)}`,
      fullLabel: `${MONTH_NAMES[m - 1]} ${y}`
    }
  }

  function inDateRange(iso, from, to) {
    if (!from && !to) return true
    if (!iso) return false
    if (from && iso < from) return false
    if (to && iso > to) return false
    return true
  }

  const safeLedgers = Array.isArray(ledgers) ? ledgers : []
  const safePayments = Array.isArray(allPayments) ? allPayments : []

  const totalCustomers = safeLedgers.length
  let activeCount = 0
  let paidCount = 0
  let upcomingCount = 0
  let dueSoonCount = 0
  let overdueCount = 0

  let totalFinanced = 0
  let totalCollected = 0
  let totalRemainingDue = 0
  let totalDueTillToday = 0
  let totalOverdue = 0
  let totalDueToday = 0
  let totalMarketPrice = 0
  let dealsWithMarketPrice = 0
  let dealsWithBuyingPrice = 0
  let totalBuyingCost = 0
  let netCapitalOutlaid = 0
  let buyingTrackedDownPayment = 0
  let buyingTrackedFinanced = 0
  let buyingTrackedCollected = 0
  let buyingTrackedReturned = 0
  let buyingTrackedExpectedReturn = 0
  let totalRetailMargin = 0
  let totalTrueExpectedProfit = 0
  let totalEmiChargeOnBuying = 0
  let perDealRealizedTrueProfit = 0
  let trueProfitableDealsCount = 0
  const missingBuyingPriceCustomers = []
  let totalDownPayment = 0
  let totalEmiCharge = 0
  let totalPrincipalInvested = 0
  let trackedDownPayment = 0
  let trackedFinanced = 0
  let trackedCollected = 0
  let perDealRealizedProfit = 0
  let profitableDealsCount = 0
  const profitRatioByCustomer = Object.create(null)
  let proRataProfitEarned = 0
  let costFirstRealizedProfit = 0
  let overdueProfitAtRisk = 0
  const dealProfits = []
  const riskCustomers = []
  let rateSum = 0
  let rateCount = 0

  const agingBuckets = [
    { key: 'd1_15', label: '1–15 days', amount: 0, count: 0, pct: 0 },
    { key: 'd16_30', label: '16–30 days', amount: 0, count: 0, pct: 0 },
    { key: 'd31_60', label: '31–60 days', amount: 0, count: 0, pct: 0 },
    { key: 'd60p', label: '60+ days', amount: 0, count: 0, pct: 0 }
  ]
  let agingTotal = 0

  const monthlyForecast = []
  const forecastMap = Object.create(null)
  for (let fd = 0; fd <= 5; fd++) {
    const fInfo = shiftYm(chartDate.year, chartDate.month, fd)
    const fObj = {
      ym: fInfo.ym,
      shortLabel: fInfo.shortLabel,
      fullLabel: fInfo.fullLabel,
      expected: 0,
      installments: 0
    }
    monthlyForecast.push(fObj)
    forecastMap[fInfo.ym] = fObj
  }
  const currentYm = shiftYm(baseDate.year, baseDate.month, 0).ym
  const overdueBacklog = { amount: 0, installments: 0 }

  let newSalesCount = 0
  let newSalesFinanced = 0
  let newSalesDown = 0
  let scheduledCount = 0
  let scheduledExpected = 0
  let scheduledPaid = 0
  let scheduledUnpaid = 0
  let earliestActivityIso = ''

  const next7End = addDaysIso(refToday, 7)
  const next30End = addDaysIso(refToday, 30)
  const winOverdue = { amount: 0, count: 0, oldestDate: '', oldestDays: 0 }
  const winDueToday = { amount: 0, count: 0 }
  const winNext7 = { amount: 0, count: 0 }
  const winNext30 = { amount: 0, count: 0 }
  let nextUpcoming = null
  const customerNameById = Object.create(null)
  const customerProductById = Object.create(null)

  const currentMonthNum = baseDate.year * 12 + (baseDate.month - 1)
  let minSchedMonthNum = currentMonthNum - 5
  let maxSchedMonthNum = currentMonthNum + 17
  for (let si = 0; si < safeLedgers.length; si++) {
    const sSched = Array.isArray(safeLedgers[si].schedule) ? safeLedgers[si].schedule : []
    for (let sj = 0; sj < sSched.length; sj++) {
      const sMonthNum = ymToMonths(String(sSched[sj].dueDate || '').slice(0, 7))
      if (sMonthNum !== null) {
        if (sMonthNum < minSchedMonthNum) minSchedMonthNum = sMonthNum
        if (sMonthNum > maxSchedMonthNum) maxSchedMonthNum = sMonthNum
      }
    }
  }
  const forStartMonth = Math.max(currentMonthNum - 24, minSchedMonthNum)
  const forEndMonth = Math.min(currentMonthNum + 30, maxSchedMonthNum)
  const forecastTimeline = []
  const forTimelineMap = Object.create(null)
  for (let fm = forStartMonth; fm <= forEndMonth; fm++) {
    const ftInfo = monthsToYmInfo(fm)
    const ftObj = {
      ym: ftInfo.ym,
      shortLabel: ftInfo.shortLabel,
      shortWithYear: ftInfo.shortWithYear,
      fullLabel: ftInfo.fullLabel,
      isCurrentMonth: ftInfo.ym === currentYm,
      isPastMonth: ftInfo.ym < currentYm,
      scheduledTotal: 0,
      paidAmount: 0,
      expected: 0,
      overdueAmount: 0,
      upcomingAmount: 0,
      installments: 0,
      totalInstallments: 0,
      items: []
    }
    forecastTimeline.push(ftObj)
    forTimelineMap[ftInfo.ym] = ftObj
  }

  for (let i = 0; i < safeLedgers.length; i++) {
    const l = safeLedgers[i]
    const c = l.customer || {}
    if (c.id) {
      customerNameById[c.id] = c.name || 'Customer'
      customerProductById[c.id] = c.product || ''
    }
    const cFinanced = Math.max(0, Math.round(Number(c.totalDue) || 0))
    const mp = Math.max(0, Math.round(Number(c.marketPrice) || 0))
    const dp = Math.max(0, Math.round(Number(c.downPayment) || 0))
    const bp = Math.max(0, Math.round(Number(c.buyingPrice) || 0))
    const cSaleDate = String(c.saleDate || '')

    if (parseIsoDate(cSaleDate) && (!earliestActivityIso || cSaleDate < earliestActivityIso)) {
      earliestActivityIso = cSaleDate
    }
    if (inDateRange(cSaleDate, dateRange.from, dateRange.to)) {
      newSalesCount++
      newSalesFinanced += cFinanced
      newSalesDown += dp
    }

    totalFinanced += cFinanced
    totalCollected += l.totalPaid
    totalRemainingDue += l.remainingDue
    totalDueTillToday += l.dueTillToday
    totalOverdue += l.overdueAmount
    totalDueToday += l.dueTodayAmount
    totalDownPayment += dp

    const dealTotalSell = dp + cFinanced
    const dealTotalReturned = dp + l.totalPaid
    if (bp > 0) {
      dealsWithBuyingPrice++
      totalBuyingCost += bp
      netCapitalOutlaid += Math.max(0, bp - dp)
      buyingTrackedDownPayment += dp
      buyingTrackedFinanced += cFinanced
      buyingTrackedCollected += l.totalPaid
      buyingTrackedReturned += dealTotalReturned
      buyingTrackedExpectedReturn += dealTotalSell
      const dealRetailMargin = mp > 0 ? mp - bp : 0
      totalRetailMargin += dealRetailMargin
      const dealEmiChargeOnBp = mp > 0 ? Math.max(0, cFinanced - Math.max(0, mp - dp)) : 0
      totalEmiChargeOnBuying += dealEmiChargeOnBp
      const dealTrueProfit = dealTotalSell - bp
      totalTrueExpectedProfit += dealTrueProfit
      if (dealTotalReturned > bp) {
        perDealRealizedTrueProfit += dealTotalReturned - bp
        trueProfitableDealsCount++
      }
    } else {
      missingBuyingPriceCustomers.push({
        customerId: c.id || '',
        customerName: c.name || 'Customer',
        product: c.product || '',
        saleDate: cSaleDate,
        totalDue: cFinanced,
        marketPrice: mp
      })
    }

    if (mp > 0) {
      dealsWithMarketPrice++
      totalMarketPrice += mp
      const principal = Math.max(0, mp - dp)
      totalPrincipalInvested += principal
      trackedDownPayment += dp
      trackedFinanced += cFinanced
      trackedCollected += l.totalPaid
      const dealProfit = Math.max(0, cFinanced - principal)
      totalEmiCharge += dealProfit
      const profitRatio = cFinanced > 0 ? dealProfit / cFinanced : 0
      if (c.id) profitRatioByCustomer[c.id] = profitRatio
      const dealProRata = cFinanced > 0 ? Math.min(dealProfit, Math.round(l.totalPaid * profitRatio)) : 0
      const dealReturned = dp + l.totalPaid
      const dealCostFirst = dealReturned > mp ? Math.min(dealProfit, dealReturned - mp) : 0
      const dealPending = Math.max(0, dealProfit - dealProRata)
      const dealOverdueRisk =
        cFinanced > 0 ? Math.min(dealPending, Math.round(l.overdueAmount * profitRatio)) : 0
      proRataProfitEarned += dealProRata
      costFirstRealizedProfit += dealCostFirst
      overdueProfitAtRisk += dealOverdueRisk
      if (dealReturned > mp) {
        perDealRealizedProfit += dealReturned - mp
        profitableDealsCount++
      }
      const bpNetCap = bp > 0 ? Math.max(0, bp - dp) : 0
      const bpTrueProfit = bp > 0 ? dealTotalSell - bp : null
      dealProfits.push({
        customerId: c.id || '',
        customerName: c.name || 'Customer',
        product: c.product || '',
        marketPrice: mp,
        buyingPrice: bp,
        retailMargin: bp > 0 ? mp - bp : null,
        trueExpectedProfit: bpTrueProfit,
        trueRoiPct:
          bp > 0 && bpNetCap > 0 ? Number(((bpTrueProfit / bpNetCap) * 100).toFixed(1)) : null,
        isBuyingCostRecovered: bp > 0 ? dealTotalReturned >= bp : null,
        principal,
        expectedProfit: dealProfit,
        proRataEarned: dealProRata,
        costFirstRealized: dealCostFirst,
        pendingProfit: dealPending,
        roiPct: principal > 0 ? Number(((dealProfit / principal) * 100).toFixed(1)) : 0,
        earnedPct: dealProfit > 0 ? Math.min(100, Math.round((dealProRata / dealProfit) * 100)) : 0,
        isCostRecovered: dealReturned >= mp
      })
    }

    if (c.interestRate !== '' && c.interestRate !== undefined && c.interestRate !== null) {
      const rNum = Number(c.interestRate)
      if (Number.isFinite(rNum)) {
        rateSum += rNum
        rateCount++
      }
    }

    if (l.statusCategory === 'paid') {
      paidCount++
    } else {
      activeCount++
      if (l.statusCategory === 'overdue') overdueCount++
      else if (l.statusCategory === 'due_soon') dueSoonCount++
      else upcomingCount++
    }

    const sched = Array.isArray(l.schedule) ? l.schedule : []
    let custOverdueInstallments = 0
    for (let sIdx = 0; sIdx < sched.length; sIdx++) {
      const row = sched[sIdx]
      const rowDate = String(row.dueDate || '')
      if (inDateRange(rowDate, dateRange.from, dateRange.to)) {
        scheduledCount++
        scheduledExpected += row.expected
        scheduledPaid += row.paid
        scheduledUnpaid += row.due
      }

      const rowYm = rowDate.slice(0, 7)
      if (rowYm && forTimelineMap[rowYm]) {
        const ftEntry = forTimelineMap[rowYm]
        ftEntry.scheduledTotal += row.expected
        ftEntry.paidAmount += row.paid
        ftEntry.totalInstallments++
        if (row.due > 0) {
          ftEntry.expected += row.due
          ftEntry.installments++
          if (row.isOverdue) ftEntry.overdueAmount += row.due
          else ftEntry.upcomingAmount += row.due
        }
        ftEntry.items.push({
          customerId: c.id || '',
          customerName: c.name || 'Customer',
          product: c.product || '',
          dueDate: rowDate,
          expected: row.expected,
          paid: row.paid,
          due: row.due,
          state: row.state,
          isOverdue: Boolean(row.isOverdue),
          isDueToday: Boolean(row.isDueToday)
        })
      }

      if (row.due > 0) {
        if (rowYm && rowYm < currentYm) {
          overdueBacklog.amount += row.due
          overdueBacklog.installments++
        } else if (forecastMap[rowYm]) {
          forecastMap[rowYm].expected += row.due
          forecastMap[rowYm].installments++
        }

        if (row.isDueToday) {
          winDueToday.amount += row.due
          winDueToday.count++
        } else if (rowDate > refToday && rowDate <= next7End) {
          winNext7.amount += row.due
          winNext7.count++
        }
        if (rowDate > refToday && rowDate <= next30End) {
          winNext30.amount += row.due
          winNext30.count++
        }
        if (rowDate >= refToday) {
          if (!nextUpcoming || rowDate < nextUpcoming.dueDate) {
            nextUpcoming = {
              dueDate: rowDate,
              amount: row.due,
              customerName: c.name || 'Customer',
              customerId: c.id || '',
              daysUntil: Math.max(0, daysBetweenIso(refToday, rowDate))
            }
          }
        }
      }
      if (row.isOverdue && row.due > 0) {
        custOverdueInstallments++
        const age = Math.abs(row.daysDiff)
        const bIdx = age <= 15 ? 0 : age <= 30 ? 1 : age <= 60 ? 2 : 3
        agingBuckets[bIdx].amount += row.due
        agingBuckets[bIdx].count++
        agingTotal += row.due

        winOverdue.amount += row.due
        winOverdue.count++
        if (!winOverdue.oldestDate || rowDate < winOverdue.oldestDate) {
          winOverdue.oldestDate = rowDate
          winOverdue.oldestDays = age
        }
      }
    }

    if (l.overdueAmount > 0 || l.dueTodayAmount > 0) {
      riskCustomers.push({
        customerId: c.id || '',
        customerName: c.name || 'Customer',
        phone: c.phone || '',
        product: c.product || '',
        overdueDays: l.overdueDays,
        overdueInstallments: custOverdueInstallments,
        overdueAmount: l.overdueAmount,
        dueTodayAmount: l.dueTodayAmount,
        dueTillToday: l.dueTillToday,
        remainingDue: l.remainingDue,
        riskLevel: l.overdueDays > 30 ? 'high' : l.overdueDays > 0 ? 'medium' : 'watch',
        ledger: l
      })
    }
  }

  riskCustomers.sort((a, b) => {
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays
    if (b.overdueAmount !== a.overdueAmount) return b.overdueAmount - a.overdueAmount
    return b.remainingDue - a.remainingDue
  })

  const totalFutureDue = Math.max(0, totalRemainingDue - totalDueTillToday)
  const totalBookValue = totalDownPayment + totalFinanced
  const avgInterestRate = rateCount > 0 ? Number((rateSum / rateCount).toFixed(1)) : null
  const avgDealSize = totalCustomers > 0 ? Math.round(totalFinanced / totalCustomers) : 0
  const collectionPct = totalFinanced > 0 ? Math.min(100, Math.round((totalCollected / totalFinanced) * 100)) : 0
  const parPct = totalRemainingDue > 0 ? Math.min(100, Math.round((totalOverdue / totalRemainingDue) * 100)) : 0

  const bookDenom = totalBookValue > 0 ? totalBookValue : 1
  const portfolioSegments = []
  if (totalDownPayment > 0) {
    portfolioSegments.push({
      key: 'down',
      label: 'Down payments',
      amount: totalDownPayment,
      pct: Math.round((totalDownPayment / bookDenom) * 100),
      widthPct: Number(((totalDownPayment / bookDenom) * 100).toFixed(2)),
      color: '#0284C7'
    })
  }
  portfolioSegments.push(
    {
      key: 'collected',
      label: 'EMI collected',
      amount: totalCollected,
      pct: totalBookValue > 0 ? Math.round((totalCollected / bookDenom) * 100) : 0,
      widthPct: totalBookValue > 0 ? Number(((totalCollected / bookDenom) * 100).toFixed(2)) : 0,
      color: '#16A34A'
    },
    {
      key: 'dueNow',
      label: 'Due till today',
      amount: totalDueTillToday,
      pct: totalBookValue > 0 ? Math.round((totalDueTillToday / bookDenom) * 100) : 0,
      widthPct: totalBookValue > 0 ? Number(((totalDueTillToday / bookDenom) * 100).toFixed(2)) : 0,
      color: '#DC2626'
    },
    {
      key: 'future',
      label: 'Upcoming EMIs',
      amount: totalFutureDue,
      pct: totalBookValue > 0 ? Math.round((totalFutureDue / bookDenom) * 100) : 0,
      widthPct: totalBookValue > 0 ? Number(((totalFutureDue / bookDenom) * 100).toFixed(2)) : 0,
      color: '#94A3B8'
    }
  )

  const statusSegments = [
    { key: 'paid', label: 'Paid off', count: paidCount, pct: totalCustomers > 0 ? Math.round((paidCount / totalCustomers) * 100) : 0, color: '#16A34A', filterKey: 'paid' },
    { key: 'upcoming', label: 'On track', count: upcomingCount, pct: totalCustomers > 0 ? Math.round((upcomingCount / totalCustomers) * 100) : 0, color: '#0284C7', filterKey: 'all' },
    { key: 'due_soon', label: 'Due soon', count: dueSoonCount, pct: totalCustomers > 0 ? Math.round((dueSoonCount / totalCustomers) * 100) : 0, color: '#D97706', filterKey: 'due_week' },
    { key: 'overdue', label: 'Overdue', count: overdueCount, pct: totalCustomers > 0 ? Math.round((overdueCount / totalCustomers) * 100) : 0, color: '#DC2626', filterKey: 'overdue' }
  ]

  const monthlyCollections = []
  const colMap = Object.create(null)
  const fromYm = dateRange.from ? dateRange.from.slice(0, 7) : ''
  const toYm = dateRange.to ? dateRange.to.slice(0, 7) : ''
  for (let cd = -5; cd <= 0; cd++) {
    const cInfo = shiftYm(chartDate.year, chartDate.month, cd)
    const cObj = {
      ym: cInfo.ym,
      shortLabel: cInfo.shortLabel,
      fullLabel: cInfo.fullLabel,
      amount: 0,
      count: 0,
      profitCollected: 0,
      principalCollected: 0,
      cumulativeProfit: 0,
      inRange: (!fromYm || cInfo.ym >= fromYm) && (!toYm || cInfo.ym <= toYm)
    }
    monthlyCollections.push(cObj)
    colMap[cInfo.ym] = cObj
  }

  let periodCollectedAmount = 0
  let periodCollectedCount = 0
  let prevCollectedAmount = 0
  const hasPrevPeriod = Boolean(dateRange.prevFrom && dateRange.prevTo)
  let lastPayment = null
  let periodProfitCollected = 0
  let priorProRataProfit = 0
  const firstColYm = monthlyCollections.length > 0 ? monthlyCollections[0].ym : ''

  let minPayMonthNum = currentMonthNum - 17
  let maxPayMonthNum = currentMonthNum
  for (let pi = 0; pi < safePayments.length; pi++) {
    const pMonthNum = ymToMonths(String(safePayments[pi].paymentDate || '').slice(0, 7))
    if (pMonthNum !== null) {
      if (pMonthNum < minPayMonthNum) minPayMonthNum = pMonthNum
      if (pMonthNum > maxPayMonthNum) maxPayMonthNum = pMonthNum
    }
  }
  const colStartMonth = Math.max(currentMonthNum - 47, minPayMonthNum)
  const colEndMonth = Math.max(currentMonthNum, maxPayMonthNum)
  const collectionsTimeline = []
  const colTimelineMap = Object.create(null)
  for (let cm = colStartMonth; cm <= colEndMonth; cm++) {
    const ctInfo = monthsToYmInfo(cm)
    const ctObj = {
      ym: ctInfo.ym,
      shortLabel: ctInfo.shortLabel,
      shortWithYear: ctInfo.shortWithYear,
      fullLabel: ctInfo.fullLabel,
      isCurrentMonth: ctInfo.ym === currentYm,
      amount: 0,
      count: 0,
      profitCollected: 0,
      principalCollected: 0,
      prevMonthDeltaPct: null,
      payments: []
    }
    collectionsTimeline.push(ctObj)
    colTimelineMap[ctInfo.ym] = ctObj
  }

  for (let pIdx = 0; pIdx < safePayments.length; pIdx++) {
    const p = safePayments[pIdx]
    const pAmt = Math.max(0, Math.round(Number(p.amount) || 0))
    const pDate = String(p.paymentDate || '')
    const pYm = pDate.slice(0, 7)
    const pRatio = p.customerId && profitRatioByCustomer[p.customerId] ? profitRatioByCustomer[p.customerId] : 0
    const pProfit = pRatio > 0 ? Math.round(pAmt * pRatio) : 0
    const pPrincipal = Math.max(0, pAmt - pProfit)

    if (parseIsoDate(pDate) && (!earliestActivityIso || pDate < earliestActivityIso)) {
      earliestActivityIso = pDate
    }

    if (
      !lastPayment ||
      pDate > lastPayment.paymentDate ||
      (pDate === lastPayment.paymentDate && String(p.createdAt || '') > lastPayment._createdAt)
    ) {
      lastPayment = {
        paymentDate: pDate,
        amount: pAmt,
        customerName: customerNameById[p.customerId] || 'Customer',
        daysAgo: parseIsoDate(pDate) ? Math.max(0, daysBetweenIso(pDate, refToday)) : 0,
        _createdAt: String(p.createdAt || '')
      }
    }

    if (inDateRange(pDate, dateRange.from, dateRange.to)) {
      periodCollectedAmount += pAmt
      periodCollectedCount++
      periodProfitCollected += pProfit
    }
    if (hasPrevPeriod && inDateRange(pDate, dateRange.prevFrom, dateRange.prevTo)) {
      prevCollectedAmount += pAmt
    }
    if (pYm && firstColYm && pYm < firstColYm) {
      priorProRataProfit += pProfit
    }

    if (colMap[pYm]) {
      colMap[pYm].amount += pAmt
      colMap[pYm].count++
      if (pRatio > 0) {
        colMap[pYm].profitCollected += pProfit
        colMap[pYm].principalCollected += pPrincipal
      }
    }

    if (colTimelineMap[pYm]) {
      const ctEntry = colTimelineMap[pYm]
      ctEntry.amount += pAmt
      ctEntry.count++
      if (pRatio > 0) {
        ctEntry.profitCollected += pProfit
        ctEntry.principalCollected += pPrincipal
      }
      ctEntry.payments.push({
        id: p.id || '',
        paymentDate: pDate,
        amount: pAmt,
        customerId: p.customerId || '',
        customerName: customerNameById[p.customerId] || 'Customer',
        product: customerProductById[p.customerId] || ''
      })
    }
  }
  if (lastPayment) delete lastPayment._createdAt

  let colNonZeroSum = 0
  let colNonZeroCount = 0
  let currentCollectionTimelineIdx = collectionsTimeline.length > 0 ? collectionsTimeline.length - 1 : 0
  for (let ctIdx = 0; ctIdx < collectionsTimeline.length; ctIdx++) {
    const ctRow = collectionsTimeline[ctIdx]
    ctRow.payments.sort((a, b) => (a.paymentDate > b.paymentDate ? -1 : a.paymentDate < b.paymentDate ? 1 : 0))
    if (ctIdx > 0 && collectionsTimeline[ctIdx - 1].amount > 0) {
      ctRow.prevMonthDeltaPct = Math.round(
        ((ctRow.amount - collectionsTimeline[ctIdx - 1].amount) / collectionsTimeline[ctIdx - 1].amount) * 100
      )
    }
    if (ctRow.amount > 0) {
      colNonZeroSum += ctRow.amount
      colNonZeroCount++
    }
    if (ctRow.isCurrentMonth) currentCollectionTimelineIdx = ctIdx
  }
  const avgMonthlyCollectionNonZero = colNonZeroCount > 0 ? Math.round(colNonZeroSum / colNonZeroCount) : 0

  let currentForecastTimelineIdx = 0
  for (let ftIdx = 0; ftIdx < forecastTimeline.length; ftIdx++) {
    const ftRow = forecastTimeline[ftIdx]
    ftRow.items.sort((a, b) => {
      const aUnpaid = a.due > 0 ? 0 : 1
      const bUnpaid = b.due > 0 ? 0 : 1
      if (aUnpaid !== bUnpaid) return aUnpaid - bUnpaid
      return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0
    })
    ftRow.collectionEfficiencyPct =
      ftRow.scheduledTotal > 0 ? Math.min(100, Math.round((ftRow.paidAmount / ftRow.scheduledTotal) * 100)) : null
    if (ftRow.isCurrentMonth) currentForecastTimelineIdx = ftIdx
  }

  const spanDays = dateRange.days || (earliestActivityIso ? Math.max(1, daysBetweenIso(earliestActivityIso, refToday) + 1) : 1)
  const collectedDeltaPct =
    hasPrevPeriod && prevCollectedAmount > 0
      ? Math.round(((periodCollectedAmount - prevCollectedAmount) / prevCollectedAmount) * 100)
      : null
  const scheduledPaidPct = scheduledExpected > 0 ? Math.min(100, Math.round((scheduledPaid / scheduledExpected) * 100)) : 0
  const periodSummary = {
    collectedAmount: periodCollectedAmount,
    collectedCount: periodCollectedCount,
    prevCollectedAmount: hasPrevPeriod ? prevCollectedAmount : null,
    collectedDeltaPct,
    newSalesCount,
    newSalesFinanced,
    newSalesDown,
    scheduledCount,
    scheduledExpected,
    scheduledPaid,
    scheduledUnpaid,
    scheduledPaidPct,
    avgDailyCollected: Math.round(periodCollectedAmount / spanDays),
    spanDays
  }
  const dateWindows = {
    overdue: winOverdue,
    dueToday: winDueToday,
    next7Days: winNext7,
    next30Days: winNext30,
    nextUpcoming,
    lastPayment
  }

  let maxMonthlyCollection = 0
  let totalLast6MonthsCollected = 0
  let runningProfit = priorProRataProfit
  let totalLast6MonthsProfit = 0
  for (let mc = 0; mc < monthlyCollections.length; mc++) {
    totalLast6MonthsCollected += monthlyCollections[mc].amount
    totalLast6MonthsProfit += monthlyCollections[mc].profitCollected
    runningProfit = Math.min(totalEmiCharge, runningProfit + monthlyCollections[mc].profitCollected)
    monthlyCollections[mc].cumulativeProfit = runningProfit
    if (monthlyCollections[mc].amount > maxMonthlyCollection) maxMonthlyCollection = monthlyCollections[mc].amount
  }

  let maxMonthlyForecast = 0
  let totalNext6MonthsExpected = 0
  for (let mf = 0; mf < monthlyForecast.length; mf++) {
    totalNext6MonthsExpected += monthlyForecast[mf].expected
    if (monthlyForecast[mf].expected > maxMonthlyForecast) maxMonthlyForecast = monthlyForecast[mf].expected
  }

  for (let ab = 0; ab < agingBuckets.length; ab++) {
    agingBuckets[ab].pct = agingTotal > 0 ? Math.round((agingBuckets[ab].amount / agingTotal) * 100) : 0
  }

  const topDebtors = safeLedgers
    .filter((l) => l.remainingDue > 0)
    .slice()
    .sort((a, b) => {
      if (b.remainingDue !== a.remainingDue) return b.remainingDue - a.remainingDue
      return b.dueTillToday - a.dueTillToday
    })
    .slice(0, 5)

  const missingMarketPriceCount = Math.max(0, totalCustomers - dealsWithMarketPrice)
  const totalCashReturnedAll = totalDownPayment + totalCollected
  const cashReturnedOnTracked = trackedDownPayment + trackedCollected
  const unrecoveredCapital = Math.max(0, totalMarketPrice - cashReturnedOnTracked)
  const realizedProfit = Math.max(0, cashReturnedOnTracked - totalMarketPrice)
  const expectedProfit = totalEmiCharge
  const totalExpectedReturn = trackedDownPayment + trackedFinanced
  const roiPct = totalPrincipalInvested > 0 ? Number(((expectedProfit / totalPrincipalInvested) * 100).toFixed(1)) : 0
  const marginOnCashValuePct = totalMarketPrice > 0 ? Number(((expectedProfit / totalMarketPrice) * 100).toFixed(1)) : 0
  const capitalRecoveredPct = totalMarketPrice > 0 ? Math.min(100, Math.round((cashReturnedOnTracked / totalMarketPrice) * 100)) : 0
  const principalRecoveredPct = totalPrincipalInvested > 0 ? Math.min(100, Math.round((trackedCollected / totalPrincipalInvested) * 100)) : 0
  let projectedBreakEven = null
  if (dealsWithMarketPrice > 0 && unrecoveredCapital > 0 && avgMonthlyCollectionNonZero > 0) {
    const monthsNeeded = Math.ceil(unrecoveredCapital / avgMonthlyCollectionNonZero)
    const targetDateIso = addMonthsIso(refToday, monthsNeeded)
    const targetInfo = monthsToYmInfo(currentMonthNum + monthsNeeded)
    projectedBreakEven = {
      months: monthsNeeded,
      targetYm: targetInfo.ym,
      targetLabel: targetInfo.fullLabel,
      targetDateIso,
      monthlyPace: avgMonthlyCollectionNonZero
    }
  }
  const investmentSummary = {
    dealsWithMarketPrice,
    missingMarketPriceCount,
    totalMarketPrice,
    totalPrincipalInvested,
    trackedDownPayment,
    trackedFinanced,
    trackedCollected,
    totalCashReturnedAll,
    cashReturnedOnTracked,
    unrecoveredCapital,
    realizedProfit,
    perDealRealizedProfit,
    profitableDealsCount,
    expectedProfit,
    totalExpectedReturn,
    roiPct,
    marginOnCashValuePct,
    capitalRecoveredPct,
    principalRecoveredPct,
    projectedBreakEven
  }

  const unrecoveredBuyingCost = Math.max(0, totalBuyingCost - buyingTrackedReturned)
  const realizedTrueProfit = Math.max(0, buyingTrackedReturned - totalBuyingCost)
  const trueRoiPct = netCapitalOutlaid > 0 ? Number(((totalTrueExpectedProfit / netCapitalOutlaid) * 100).toFixed(1)) : 0
  const marginOnBuyingCostPct = totalBuyingCost > 0 ? Number(((totalTrueExpectedProfit / totalBuyingCost) * 100).toFixed(1)) : 0
  const buyingCostRecoveredPct = totalBuyingCost > 0 ? Math.min(100, Math.round((buyingTrackedReturned / totalBuyingCost) * 100)) : 0
  let projectedTrueBreakEven = null
  if (dealsWithBuyingPrice > 0 && unrecoveredBuyingCost > 0 && avgMonthlyCollectionNonZero > 0) {
    const bpMonthsNeeded = Math.ceil(unrecoveredBuyingCost / avgMonthlyCollectionNonZero)
    const bpTargetDateIso = addMonthsIso(refToday, bpMonthsNeeded)
    const bpTargetInfo = monthsToYmInfo(currentMonthNum + bpMonthsNeeded)
    projectedTrueBreakEven = {
      months: bpMonthsNeeded,
      targetYm: bpTargetInfo.ym,
      targetLabel: bpTargetInfo.fullLabel,
      targetDateIso: bpTargetDateIso,
      monthlyPace: avgMonthlyCollectionNonZero
    }
  }
  const buyingSummary = {
    dealsWithBuyingPrice,
    missingBuyingPriceCount: missingBuyingPriceCustomers.length,
    missingBuyingPriceCustomers,
    totalBuyingCost,
    netCapitalOutlaid,
    buyingTrackedDownPayment,
    buyingTrackedFinanced,
    buyingTrackedCollected,
    buyingTrackedReturned,
    buyingTrackedExpectedReturn,
    unrecoveredBuyingCost,
    realizedTrueProfit,
    perDealRealizedTrueProfit,
    trueProfitableDealsCount,
    totalRetailMargin,
    totalEmiChargeOnBuying,
    totalTrueExpectedProfit,
    trueRoiPct,
    marginOnBuyingCostPct,
    buyingCostRecoveredPct,
    projectedTrueBreakEven
  }

  const activeProRataProfit = Math.max(0, proRataProfitEarned - costFirstRealizedProfit)
  const pendingProfit = Math.max(0, expectedProfit - proRataProfitEarned)
  const pendingOnTrackProfit = Math.max(0, pendingProfit - overdueProfitAtRisk)
  const proRataEarnedPct = expectedProfit > 0 ? Math.min(100, Math.round((proRataProfitEarned / expectedProfit) * 100)) : 0
  const costFirstRealizedPct = expectedProfit > 0 ? Math.min(100, Math.round((costFirstRealizedProfit / expectedProfit) * 100)) : 0
  const pendingProfitPct = expectedProfit > 0 ? Math.max(0, 100 - proRataEarnedPct) : 0
  const profitShareOfEmiPct = trackedFinanced > 0 ? Number(((expectedProfit / trackedFinanced) * 100).toFixed(1)) : 0
  const profitPerThousandEmi = trackedFinanced > 0 ? Math.round((expectedProfit / trackedFinanced) * 1000) : 0
  const profitDenom = expectedProfit > 0 ? expectedProfit : 1
  const profitSegments = [
    {
      key: 'realized',
      label: 'Realized (cost-recovered)',
      amount: costFirstRealizedProfit,
      pct: expectedProfit > 0 ? Math.round((costFirstRealizedProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((costFirstRealizedProfit / profitDenom) * 100).toFixed(2)) : 0,
      color: '#0D9488'
    },
    {
      key: 'accrued',
      label: 'Pro-rata earned (active)',
      amount: activeProRataProfit,
      pct: expectedProfit > 0 ? Math.round((activeProRataProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((activeProRataProfit / profitDenom) * 100).toFixed(2)) : 0,
      color: '#16A34A'
    },
    {
      key: 'pending_ontrack',
      label: 'Pending (on track)',
      amount: pendingOnTrackProfit,
      pct: expectedProfit > 0 ? Math.round((pendingOnTrackProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((pendingOnTrackProfit / profitDenom) * 100).toFixed(2)) : 0,
      color: '#0284C7'
    },
    {
      key: 'pending_overdue',
      label: 'Pending (overdue risk)',
      amount: overdueProfitAtRisk,
      pct: expectedProfit > 0 ? Math.round((overdueProfitAtRisk / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((overdueProfitAtRisk / profitDenom) * 100).toFixed(2)) : 0,
      color: '#DC2626'
    }
  ]
  const topProfitDeals = dealProfits
    .slice()
    .sort((a, b) => {
      if (b.expectedProfit !== a.expectedProfit) return b.expectedProfit - a.expectedProfit
      return b.proRataEarned - a.proRataEarned
    })
    .slice(0, 5)
  const profitBreakdown = {
    expectedProfit,
    proRataProfitEarned,
    costFirstRealizedProfit,
    activeProRataProfit,
    pendingProfit,
    pendingOnTrackProfit,
    overdueProfitAtRisk,
    proRataEarnedPct,
    costFirstRealizedPct,
    pendingProfitPct,
    profitShareOfEmiPct,
    profitPerThousandEmi,
    periodProfitCollected,
    totalLast6MonthsProfit,
    profitSegments,
    dealProfits: topProfitDeals
  }

  return {
    totalCustomers,
    activeCount,
    paidCount,
    upcomingCount,
    dueSoonCount,
    overdueCount,
    totalFinanced,
    totalCollected,
    totalRemainingDue,
    totalDueTillToday,
    totalOverdue,
    totalDueToday,
    totalFutureDue,
    totalMarketPrice,
    dealsWithMarketPrice,
    totalDownPayment,
    totalBookValue,
    totalEmiCharge,
    avgInterestRate,
    avgDealSize,
    collectionPct,
    parPct,
    portfolioSegments,
    statusSegments,
    monthlyCollections,
    maxMonthlyCollection,
    totalLast6MonthsCollected,
    monthlyForecast,
    maxMonthlyForecast,
    totalNext6MonthsExpected,
    overdueBacklog,
    dateRange,
    periodSummary,
    dateWindows,
    agingBuckets,
    agingTotal,
    riskCustomers,
    topDebtors,
    investmentSummary,
    buyingSummary,
    profitBreakdown,
    collectionsTimeline,
    currentCollectionTimelineIdx,
    avgMonthlyCollectionNonZero,
    forecastTimeline,
    currentForecastTimelineIdx
  }
}

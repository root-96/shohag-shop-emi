import { addDaysIso, daysBetweenIso, parseIsoDate, todayIso } from './date.js'
import { inDateRange, resolveStatsDateRange, shiftYm } from './statsHelpers.js'
import { buildProfitAndInvestmentSummaries } from './statsProfit.js'
import {
  createAgingBuckets,
  finalizeAgingBuckets,
  getTopDebtors,
  sortRiskCustomers
} from './statsRisk.js'
import {
  createCapitalTimeline,
  createCollectionsTimeline,
  createForecastTimeline,
  createMonthlyCollectionsSeed,
  createMonthlyForecastSeed,
  createSalesProfitTimeline,
  finalizeCapitalTimeline,
  finalizeCollectionsTimeline,
  finalizeForecastTimeline,
  summarizeMonthlyCollections,
  summarizeMonthlyForecast
} from './statsTimelines.js'

export { resolveStatsDateRange }

export function computeBusinessStats(ledgers, allPayments, today, rangeOpts) {
  const refToday = today || todayIso()
  const opts = rangeOpts || {}
  const dateRange = resolveStatsDateRange(opts.preset, opts.from, opts.to, refToday)
  const baseDate = parseIsoDate(refToday) || { year: 2026, month: 12, day: 1 }
  const chartAnchorIso = dateRange.to || refToday
  const chartDate = parseIsoDate(chartAnchorIso) || baseDate
  const currentYm = shiftYm(baseDate.year, baseDate.month, 0).ym
  const currentMonthNum = baseDate.year * 12 + (baseDate.month - 1)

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
  let totalDownPayment = 0

  const profitAcc = {
    totalMarketPrice: 0,
    dealsWithMarketPrice: 0,
    dealsWithBuyingPrice: 0,
    dealsWithBothBuyAndMarket: 0,
    totalBuyingCost: 0,
    netCapitalOutlaid: 0,
    buyingTrackedDownPayment: 0,
    buyingTrackedFinanced: 0,
    buyingTrackedCollected: 0,
    buyingTrackedReturned: 0,
    buyingTrackedExpectedReturn: 0,
    totalRetailMargin: 0,
    totalTrueExpectedProfit: 0,
    totalEmiChargeOnBuying: 0,
    totalUnattributedTrueProfit: 0,
    perDealRealizedTrueProfit: 0,
    trueProfitableDealsCount: 0,
    proRataTrueProfitEarned: 0,
    overdueTrueProfitAtRisk: 0,
    lossDealsCount: 0,
    missingBuyingPriceCustomers: [],
    trueDealProfits: [],
    totalEmiCharge: 0,
    totalPrincipalInvested: 0,
    trackedDownPayment: 0,
    trackedFinanced: 0,
    trackedCollected: 0,
    perDealRealizedProfit: 0,
    profitableDealsCount: 0,
    proRataProfitEarned: 0,
    costFirstRealizedProfit: 0,
    overdueProfitAtRisk: 0,
    dealProfits: []
  }

  const profitRatioByCustomer = Object.create(null)
  const trueProfitRatioByCustomer = Object.create(null)
  const hasBuyPriceById = Object.create(null)
  const riskCustomers = []
  let totalCapitalAtRisk = 0
  let capitalAtRiskCount = 0
  let rateSum = 0
  let rateCount = 0

  const agingBuckets = createAgingBuckets()
  let agingTotal = 0

  const { monthlyForecast, forecastMap } = createMonthlyForecastSeed(chartDate)
  const { forecastTimeline, forTimelineMap } = createForecastTimeline(safeLedgers, currentMonthNum, currentYm)
  const { salesProfitTimeline, salesTimelineMap } = createSalesProfitTimeline(safeLedgers, currentMonthNum, currentYm)
  const { capitalTimeline, capitalTimelineMap } = createCapitalTimeline(safeLedgers, safePayments, currentMonthNum, currentYm)
  const firstCapYm = capitalTimeline.length > 0 ? capitalTimeline[0].ym : ''
  let priorCapOut = 0
  let priorCapBack = 0
  const overdueBacklog = { amount: 0, installments: 0 }

  let newSalesCount = 0
  let newSalesFinanced = 0
  let newSalesDown = 0
  let bookedTrackedCount = 0
  let bookedBuyingCost = 0
  let bookedMarketProfit = 0
  let bookedEmiProfit = 0
  let bookedCombinedProfit = 0
  let periodCollectedTrueProfit = 0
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
    const saleYm = cSaleDate.slice(0, 7)
    if (saleYm && salesTimelineMap[saleYm]) {
      salesTimelineMap[saleYm].dealsCount++
      salesTimelineMap[saleYm].totalSellValue += dealTotalSell
    }
    if (bp > 0) {
      if (c.id) hasBuyPriceById[c.id] = true
      profitAcc.dealsWithBuyingPrice++
      profitAcc.totalBuyingCost += bp
      const bpNetCap = Math.max(0, bp - dp)
      profitAcc.netCapitalOutlaid += bpNetCap
      profitAcc.buyingTrackedDownPayment += dp
      profitAcc.buyingTrackedFinanced += cFinanced
      profitAcc.buyingTrackedCollected += l.totalPaid
      profitAcc.buyingTrackedReturned += dealTotalReturned
      profitAcc.buyingTrackedExpectedReturn += dealTotalSell
      const dealRetailMargin = mp > 0 ? mp - bp : 0
      const dealEmiChargeOnBp = mp > 0 ? Math.max(0, cFinanced - Math.max(0, mp - dp)) : 0
      const dealTrueProfit = dealTotalSell - bp
      const dealTrueRatio = dealTotalSell > 0 && dealTrueProfit > 0 ? dealTrueProfit / dealTotalSell : 0
      if (c.id) trueProfitRatioByCustomer[c.id] = dealTrueRatio
      if (inDateRange(cSaleDate, dateRange.from, dateRange.to)) {
        bookedTrackedCount++
        bookedBuyingCost += bp
        bookedMarketProfit += dealRetailMargin
        bookedEmiProfit += dealEmiChargeOnBp
        bookedCombinedProfit += dealTrueProfit
        periodCollectedTrueProfit += Math.round(dp * dealTrueRatio)
      }
      if (saleYm && salesTimelineMap[saleYm]) {
        const stEntry = salesTimelineMap[saleYm]
        stEntry.buyTrackedCount++
        stEntry.buyingCost += bp
        stEntry.marketProfit += dealRetailMargin
        stEntry.emiProfit += dealEmiChargeOnBp
        stEntry.combinedProfit += dealTrueProfit
      }
      if (saleYm && capitalTimelineMap[saleYm]) {
        const ctEntry = capitalTimelineMap[saleYm]
        ctEntry.cashOut += bp
        ctEntry.downBack += dp
        ctEntry.cashBack += dp
      } else if (saleYm && firstCapYm && saleYm < firstCapYm) {
        priorCapOut += bp
        priorCapBack += dp
      }
      const dealUnattributed = mp > 0 ? dealTrueProfit - (dealRetailMargin + dealEmiChargeOnBp) : dealTrueProfit
      if (mp > 0) profitAcc.dealsWithBothBuyAndMarket++
      profitAcc.totalRetailMargin += dealRetailMargin
      profitAcc.totalEmiChargeOnBuying += dealEmiChargeOnBp
      profitAcc.totalTrueExpectedProfit += dealTrueProfit
      profitAcc.totalUnattributedTrueProfit += dealUnattributed
      if (dealTrueProfit < 0 || (mp > 0 && dealRetailMargin < 0)) {
        profitAcc.lossDealsCount++
      }
      const dealTrueProRata =
        dealTotalSell > 0
          ? dealTrueProfit > 0
            ? Math.min(dealTrueProfit, Math.round(dealTrueProfit * (dealTotalReturned / dealTotalSell)))
            : Math.round(dealTrueProfit * Math.min(1, dealTotalReturned / dealTotalSell))
          : 0
      const dealTruePending = dealTrueProfit > 0 ? Math.max(0, dealTrueProfit - dealTrueProRata) : 0
      const dealTrueOverdueRisk =
        dealTotalSell > 0 && dealTrueProfit > 0
          ? Math.min(dealTruePending, Math.round(dealTrueProfit * (l.overdueAmount / dealTotalSell)))
          : 0
      profitAcc.proRataTrueProfitEarned += dealTrueProRata
      profitAcc.overdueTrueProfitAtRisk += dealTrueOverdueRisk
      if (dealTotalReturned > bp) {
        profitAcc.perDealRealizedTrueProfit += dealTotalReturned - bp
        profitAcc.trueProfitableDealsCount++
      }
      const positiveSplitBase = Math.max(0, dealRetailMargin) + Math.max(0, dealEmiChargeOnBp)
      profitAcc.trueDealProfits.push({
        customerId: c.id || '',
        customerName: c.name || 'Customer',
        product: c.product || '',
        buyingPrice: bp,
        marketPrice: mp,
        downPayment: dp,
        totalSellPrice: dealTotalSell,
        totalReturned: dealTotalReturned,
        retailMargin: mp > 0 ? dealRetailMargin : null,
        emiChargeProfit: mp > 0 ? dealEmiChargeOnBp : null,
        trueExpectedProfit: dealTrueProfit,
        marketProfitSharePct:
          mp > 0 && positiveSplitBase > 0 ? Math.round((Math.max(0, dealRetailMargin) / positiveSplitBase) * 100) : 0,
        emiProfitSharePct:
          mp > 0 && positiveSplitBase > 0 ? Math.round((Math.max(0, dealEmiChargeOnBp) / positiveSplitBase) * 100) : 0,
        trueRoiPct: bpNetCap > 0 ? Number(((dealTrueProfit / bpNetCap) * 100).toFixed(1)) : 0,
        markupOnCostPct: Number(((dealTrueProfit / bp) * 100).toFixed(1)),
        netMarginPct: dealTotalSell > 0 ? Number(((dealTrueProfit / dealTotalSell) * 100).toFixed(1)) : 0,
        proRataTrueEarned: dealTrueProRata,
        earnedPct:
          dealTrueProfit > 0
            ? Math.min(100, Math.round((Math.max(0, dealTrueProRata) / dealTrueProfit) * 100))
            : dealTotalReturned >= bp
              ? 100
              : 0,
        isBuyingCostRecovered: dealTotalReturned >= bp,
        hasLoss: dealTrueProfit < 0 || (mp > 0 && dealRetailMargin < 0)
      })
    } else {
      profitAcc.missingBuyingPriceCustomers.push({
        customerId: c.id || '',
        customerName: c.name || 'Customer',
        product: c.product || '',
        saleDate: cSaleDate,
        totalDue: cFinanced,
        marketPrice: mp
      })
    }

    if (mp > 0) {
      profitAcc.dealsWithMarketPrice++
      profitAcc.totalMarketPrice += mp
      const principal = Math.max(0, mp - dp)
      profitAcc.totalPrincipalInvested += principal
      profitAcc.trackedDownPayment += dp
      profitAcc.trackedFinanced += cFinanced
      profitAcc.trackedCollected += l.totalPaid
      const dealProfit = Math.max(0, cFinanced - principal)
      profitAcc.totalEmiCharge += dealProfit
      const profitRatio = cFinanced > 0 ? dealProfit / cFinanced : 0
      if (c.id) profitRatioByCustomer[c.id] = profitRatio
      const dealProRata = cFinanced > 0 ? Math.min(dealProfit, Math.round(l.totalPaid * profitRatio)) : 0
      const dealCostFirst = dealTotalReturned > mp ? Math.min(dealProfit, dealTotalReturned - mp) : 0
      const dealPending = Math.max(0, dealProfit - dealProRata)
      const dealOverdueRisk =
        cFinanced > 0 ? Math.min(dealPending, Math.round(l.overdueAmount * profitRatio)) : 0
      profitAcc.proRataProfitEarned += dealProRata
      profitAcc.costFirstRealizedProfit += dealCostFirst
      profitAcc.overdueProfitAtRisk += dealOverdueRisk
      if (dealTotalReturned > mp) {
        profitAcc.perDealRealizedProfit += dealTotalReturned - mp
        profitAcc.profitableDealsCount++
      }
      const bpNetCap = bp > 0 ? Math.max(0, bp - dp) : 0
      const bpTrueProfit = bp > 0 ? dealTotalSell - bp : null
      profitAcc.dealProfits.push({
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
        isCostRecovered: dealTotalReturned >= mp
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
        if (rowDate >= refToday && (!nextUpcoming || rowDate < nextUpcoming.dueDate)) {
          nextUpcoming = {
            dueDate: rowDate,
            amount: row.due,
            customerName: c.name || 'Customer',
            customerId: c.id || '',
            daysUntil: Math.max(0, daysBetweenIso(refToday, rowDate))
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
      const unrecoveredBuyCost = bp > 0 ? Math.max(0, bp - dealTotalReturned) : null
      if (l.overdueAmount > 0 && unrecoveredBuyCost > 0) {
        totalCapitalAtRisk += unrecoveredBuyCost
        capitalAtRiskCount++
      }
      riskCustomers.push({
        customerId: c.id || '',
        customerName: c.name || 'Customer',
        phone: c.phone || '',
        product: c.product || '',
        buyingPrice: bp,
        unrecoveredBuyCost,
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

  sortRiskCustomers(riskCustomers)
  finalizeAgingBuckets(agingBuckets, agingTotal)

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

  const { monthlyCollections, colMap } = createMonthlyCollectionsSeed(chartDate, dateRange)
  const { collectionsTimeline, colTimelineMap } = createCollectionsTimeline(safePayments, currentMonthNum, currentYm)

  let periodCollectedAmount = 0
  let periodCollectedCount = 0
  let prevCollectedAmount = 0
  const hasPrevPeriod = Boolean(dateRange.prevFrom && dateRange.prevTo)
  let lastPayment = null
  let periodProfitCollected = 0
  let priorProRataProfit = 0
  const firstColYm = monthlyCollections.length > 0 ? monthlyCollections[0].ym : ''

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
      if (p.customerId && trueProfitRatioByCustomer[p.customerId]) {
        periodCollectedTrueProfit += Math.round(pAmt * trueProfitRatioByCustomer[p.customerId])
      }
    }
    if (p.customerId && hasBuyPriceById[p.customerId]) {
      if (pYm && capitalTimelineMap[pYm]) {
        capitalTimelineMap[pYm].emiBack += pAmt
        capitalTimelineMap[pYm].cashBack += pAmt
      } else if (pYm && firstCapYm && pYm < firstCapYm) {
        priorCapBack += pAmt
      }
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

  const { currentCollectionTimelineIdx, avgMonthlyCollectionNonZero } = finalizeCollectionsTimeline(collectionsTimeline)
  const { currentForecastTimelineIdx } = finalizeForecastTimeline(forecastTimeline)
  finalizeCapitalTimeline(capitalTimeline, priorCapOut, priorCapBack)
  const { maxMonthlyCollection, totalLast6MonthsCollected, totalLast6MonthsProfit } = summarizeMonthlyCollections(
    monthlyCollections,
    priorProRataProfit,
    profitAcc.totalEmiCharge
  )
  const { maxMonthlyForecast, totalNext6MonthsExpected } = summarizeMonthlyForecast(monthlyForecast)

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
    bookedTrackedCount,
    bookedBuyingCost,
    bookedMarketProfit,
    bookedEmiProfit,
    bookedCombinedProfit,
    collectedTrueProfit: periodCollectedTrueProfit,
    scheduledCount,
    scheduledExpected,
    scheduledPaid,
    scheduledUnpaid,
    scheduledPaidPct,
    avgDailyCollected: Math.round(periodCollectedAmount / spanDays),
    spanDays
  }

  const { investmentSummary, buyingSummary, profitBreakdown } = buildProfitAndInvestmentSummaries({
    acc: profitAcc,
    totalCustomers,
    totalDownPayment,
    totalCollected,
    avgMonthlyCollectionNonZero,
    refToday,
    currentMonthNum,
    periodProfitCollected,
    totalLast6MonthsProfit
  })

  const capitalAtRisk = {
    amount: totalCapitalAtRisk,
    count: capitalAtRiskCount,
    pctOfBuyingCost: profitAcc.totalBuyingCost > 0 ? Math.round((totalCapitalAtRisk / profitAcc.totalBuyingCost) * 100) : 0,
    pctOfUnrecovered:
      buyingSummary.unrecoveredBuyingCost > 0
        ? Math.min(100, Math.round((totalCapitalAtRisk / buyingSummary.unrecoveredBuyingCost) * 100))
        : 0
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
    totalMarketPrice: profitAcc.totalMarketPrice,
    dealsWithMarketPrice: profitAcc.dealsWithMarketPrice,
    totalDownPayment,
    totalBookValue,
    totalEmiCharge: profitAcc.totalEmiCharge,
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
    dateWindows: {
      overdue: winOverdue,
      dueToday: winDueToday,
      next7Days: winNext7,
      next30Days: winNext30,
      nextUpcoming,
      lastPayment
    },
    agingBuckets,
    agingTotal,
    riskCustomers,
    topDebtors: getTopDebtors(safeLedgers, 5),
    investmentSummary,
    buyingSummary,
    profitBreakdown,
    capitalAtRisk,
    salesProfitTimeline,
    capitalTimeline,
    collectionsTimeline,
    currentCollectionTimelineIdx,
    avgMonthlyCollectionNonZero,
    forecastTimeline,
    currentForecastTimelineIdx
  }
}

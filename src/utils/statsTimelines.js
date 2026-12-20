import { monthsToYmInfo, shiftYm, ymToMonths } from './statsHelpers.js'

export function createMonthlyForecastSeed(chartDate) {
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
  return { monthlyForecast, forecastMap }
}

export function createForecastTimeline(safeLedgers, currentMonthNum, currentYm) {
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
  return { forecastTimeline, forTimelineMap }
}

export function createMonthlyCollectionsSeed(chartDate, dateRange) {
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
  return { monthlyCollections, colMap }
}

export function createCollectionsTimeline(safePayments, currentMonthNum, currentYm) {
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
  return { collectionsTimeline, colTimelineMap }
}

export function finalizeCollectionsTimeline(collectionsTimeline) {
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
  return {
    currentCollectionTimelineIdx,
    avgMonthlyCollectionNonZero: colNonZeroCount > 0 ? Math.round(colNonZeroSum / colNonZeroCount) : 0
  }
}

export function finalizeForecastTimeline(forecastTimeline) {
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
  return { currentForecastTimelineIdx }
}

export function summarizeMonthlyCollections(monthlyCollections, priorProRataProfit, totalEmiCharge) {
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
  return { maxMonthlyCollection, totalLast6MonthsCollected, totalLast6MonthsProfit }
}

export function summarizeMonthlyForecast(monthlyForecast) {
  let maxMonthlyForecast = 0
  let totalNext6MonthsExpected = 0
  for (let mf = 0; mf < monthlyForecast.length; mf++) {
    totalNext6MonthsExpected += monthlyForecast[mf].expected
    if (monthlyForecast[mf].expected > maxMonthlyForecast) maxMonthlyForecast = monthlyForecast[mf].expected
  }
  return { maxMonthlyForecast, totalNext6MonthsExpected }
}

export function createSalesProfitTimeline(safeLedgers, currentMonthNum, currentYm) {
  let minSaleMonthNum = currentMonthNum - 5
  for (let i = 0; i < safeLedgers.length; i++) {
    const c = safeLedgers[i]?.customer || {}
    const mNum = ymToMonths(String(c.saleDate || '').slice(0, 7))
    if (mNum !== null && mNum < minSaleMonthNum) minSaleMonthNum = mNum
  }
  const startMonth = Math.max(currentMonthNum - 23, Math.min(currentMonthNum - 5, minSaleMonthNum))
  const salesProfitTimeline = []
  const salesTimelineMap = Object.create(null)
  for (let m = startMonth; m <= currentMonthNum; m++) {
    const info = monthsToYmInfo(m)
    const obj = {
      ym: info.ym,
      shortLabel: info.shortLabel,
      shortWithYear: info.shortWithYear,
      fullLabel: info.fullLabel,
      isCurrentMonth: info.ym === currentYm,
      dealsCount: 0,
      buyTrackedCount: 0,
      buyingCost: 0,
      totalSellValue: 0,
      marketProfit: 0,
      emiProfit: 0,
      combinedProfit: 0
    }
    salesProfitTimeline.push(obj)
    salesTimelineMap[info.ym] = obj
  }
  return { salesProfitTimeline, salesTimelineMap }
}

export function createCapitalTimeline(safeLedgers, safePayments, currentMonthNum, currentYm) {
  let minMonthNum = currentMonthNum - 5
  for (let i = 0; i < safeLedgers.length; i++) {
    const c = safeLedgers[i]?.customer || {}
    const mNum = ymToMonths(String(c.saleDate || '').slice(0, 7))
    if (mNum !== null && mNum < minMonthNum) minMonthNum = mNum
  }
  for (let j = 0; j < safePayments.length; j++) {
    const pNum = ymToMonths(String(safePayments[j]?.paymentDate || '').slice(0, 7))
    if (pNum !== null && pNum < minMonthNum) minMonthNum = pNum
  }
  const startMonth = Math.max(currentMonthNum - 23, Math.min(currentMonthNum - 5, minMonthNum))
  const capitalTimeline = []
  const capitalTimelineMap = Object.create(null)
  for (let m = startMonth; m <= currentMonthNum; m++) {
    const info = monthsToYmInfo(m)
    const obj = {
      ym: info.ym,
      shortLabel: info.shortLabel,
      shortWithYear: info.shortWithYear,
      fullLabel: info.fullLabel,
      isCurrentMonth: info.ym === currentYm,
      cashOut: 0,
      cashBack: 0,
      downBack: 0,
      emiBack: 0,
      netFlow: 0,
      cumulativeTiedUp: 0
    }
    capitalTimeline.push(obj)
    capitalTimelineMap[info.ym] = obj
  }
  return { capitalTimeline, capitalTimelineMap }
}

export function finalizeCapitalTimeline(capitalTimeline, priorCashOut, priorCashBack) {
  let runningOut = priorCashOut
  let runningBack = priorCashBack
  for (let i = 0; i < capitalTimeline.length; i++) {
    const row = capitalTimeline[i]
    row.netFlow = row.cashBack - row.cashOut
    runningOut += row.cashOut
    runningBack += row.cashBack
    row.cumulativeTiedUp = Math.max(0, runningOut - runningBack)
  }
}

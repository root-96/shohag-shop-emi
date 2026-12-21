import { addMonthsIso } from './date.js'
import { monthsToYmInfo } from './statsHelpers.js'

function compareDateDesc(aDate, bDate) {
  const a = String(aDate || '').trim()
  const b = String(bDate || '').trim()
  if (a === b) return 0
  if (!a) return 1
  if (!b) return -1
  return a > b ? -1 : 1
}

function buildBreakEven(active, unrecovered, avgMonthlyCollectionNonZero, refToday, currentMonthNum) {
  if (!active || unrecovered <= 0 || avgMonthlyCollectionNonZero <= 0) return null
  const monthsNeeded = Math.ceil(unrecovered / avgMonthlyCollectionNonZero)
  const targetDateIso = addMonthsIso(refToday, monthsNeeded)
  const targetInfo = monthsToYmInfo(currentMonthNum + monthsNeeded)
  return {
    months: monthsNeeded,
    targetYm: targetInfo.ym,
    targetLabel: targetInfo.fullLabel,
    targetDateIso,
    monthlyPace: avgMonthlyCollectionNonZero
  }
}

export function createProfitAccumulator() {
  return {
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
}

export function buildProfitAndInvestmentSummaries({
  acc,
  totalCustomers,
  totalDownPayment,
  totalCollected,
  avgMonthlyCollectionNonZero,
  refToday,
  currentMonthNum,
  periodProfitCollected,
  totalLast6MonthsProfit
}) {
  const missingMarketPriceCount = Math.max(0, totalCustomers - acc.dealsWithMarketPrice)
  const totalCashReturnedAll = totalDownPayment + totalCollected
  const cashReturnedOnTracked = acc.trackedDownPayment + acc.trackedCollected
  const unrecoveredCapital = Math.max(0, acc.totalMarketPrice - cashReturnedOnTracked)
  const realizedProfit = Math.max(0, cashReturnedOnTracked - acc.totalMarketPrice)
  const expectedProfit = acc.totalEmiCharge
  const totalExpectedReturn = acc.trackedDownPayment + acc.trackedFinanced
  const roiPct = acc.totalPrincipalInvested > 0 ? Number(((expectedProfit / acc.totalPrincipalInvested) * 100).toFixed(1)) : 0
  const marginOnCashValuePct = acc.totalMarketPrice > 0 ? Number(((expectedProfit / acc.totalMarketPrice) * 100).toFixed(1)) : 0
  const capitalRecoveredPct = acc.totalMarketPrice > 0 ? Math.min(100, Math.round((cashReturnedOnTracked / acc.totalMarketPrice) * 100)) : 0
  const principalRecoveredPct = acc.totalPrincipalInvested > 0 ? Math.min(100, Math.round((acc.trackedCollected / acc.totalPrincipalInvested) * 100)) : 0
  const projectedBreakEven = buildBreakEven(
    acc.dealsWithMarketPrice > 0,
    unrecoveredCapital,
    avgMonthlyCollectionNonZero,
    refToday,
    currentMonthNum
  )

  const investmentSummary = {
    dealsWithMarketPrice: acc.dealsWithMarketPrice,
    missingMarketPriceCount,
    totalMarketPrice: acc.totalMarketPrice,
    totalPrincipalInvested: acc.totalPrincipalInvested,
    trackedDownPayment: acc.trackedDownPayment,
    trackedFinanced: acc.trackedFinanced,
    trackedCollected: acc.trackedCollected,
    totalCashReturnedAll,
    cashReturnedOnTracked,
    unrecoveredCapital,
    realizedProfit,
    perDealRealizedProfit: acc.perDealRealizedProfit,
    profitableDealsCount: acc.profitableDealsCount,
    expectedProfit,
    totalExpectedReturn,
    roiPct,
    marginOnCashValuePct,
    capitalRecoveredPct,
    principalRecoveredPct,
    projectedBreakEven
  }

  const unrecoveredBuyingCost = Math.max(0, acc.totalBuyingCost - acc.buyingTrackedReturned)
  const realizedTrueProfit = Math.max(0, acc.buyingTrackedReturned - acc.totalBuyingCost)
  const trueRoiPct = acc.netCapitalOutlaid > 0 ? Number(((acc.totalTrueExpectedProfit / acc.netCapitalOutlaid) * 100).toFixed(1)) : 0
  const marginOnBuyingCostPct = acc.totalBuyingCost > 0 ? Number(((acc.totalTrueExpectedProfit / acc.totalBuyingCost) * 100).toFixed(1)) : 0
  const retailMarginOnCostPct = acc.totalBuyingCost > 0 ? Number(((acc.totalRetailMargin / acc.totalBuyingCost) * 100).toFixed(1)) : 0
  const emiChargeOnCostPct = acc.totalBuyingCost > 0 ? Number(((acc.totalEmiChargeOnBuying / acc.totalBuyingCost) * 100).toFixed(1)) : 0
  const netMarginOnSalePct = acc.buyingTrackedExpectedReturn > 0 ? Number(((acc.totalTrueExpectedProfit / acc.buyingTrackedExpectedReturn) * 100).toFixed(1)) : 0
  const buyingCostRecoveredPct = acc.totalBuyingCost > 0 ? Math.min(100, Math.round((acc.buyingTrackedReturned / acc.totalBuyingCost) * 100)) : 0

  const splitDenom = Math.max(0, acc.totalRetailMargin) + Math.max(0, acc.totalEmiChargeOnBuying) + Math.max(0, acc.totalUnattributedTrueProfit)
  const retailMarginSharePct = splitDenom > 0 ? Math.round((Math.max(0, acc.totalRetailMargin) / splitDenom) * 100) : 0
  const emiChargeSharePct = splitDenom > 0 ? Math.round((Math.max(0, acc.totalEmiChargeOnBuying) / splitDenom) * 100) : 0
  const unattributedSharePct =
    splitDenom > 0 && acc.totalUnattributedTrueProfit > 0
      ? Math.max(0, 100 - retailMarginSharePct - emiChargeSharePct)
      : 0

  const trueProfitMixSegments = []
  if (acc.totalRetailMargin > 0) {
    trueProfitMixSegments.push({
      key: 'market_margin',
      label: 'Market sale profit',
      amount: acc.totalRetailMargin,
      pct: retailMarginSharePct,
      widthPct: splitDenom > 0 ? Number(((acc.totalRetailMargin / splitDenom) * 100).toFixed(2)) : 0,
      color: '#0284C7'
    })
  }
  if (acc.totalEmiChargeOnBuying > 0) {
    trueProfitMixSegments.push({
      key: 'emi_charge',
      label: 'EMI charge profit',
      amount: acc.totalEmiChargeOnBuying,
      pct: emiChargeSharePct,
      widthPct: splitDenom > 0 ? Number(((acc.totalEmiChargeOnBuying / splitDenom) * 100).toFixed(2)) : 0,
      color: '#16A34A'
    })
  }
  if (acc.totalUnattributedTrueProfit > 0) {
    trueProfitMixSegments.push({
      key: 'unattributed',
      label: 'Other (no market price)',
      amount: acc.totalUnattributedTrueProfit,
      pct: unattributedSharePct,
      widthPct: splitDenom > 0 ? Number(((acc.totalUnattributedTrueProfit / splitDenom) * 100).toFixed(2)) : 0,
      color: '#94A3B8'
    })
  }

  const pendingTrueProfit = Math.max(0, acc.totalTrueExpectedProfit - acc.proRataTrueProfitEarned)
  const proRataTrueEarnedPct =
    acc.totalTrueExpectedProfit > 0
      ? Math.min(100, Math.round((Math.max(0, acc.proRataTrueProfitEarned) / acc.totalTrueExpectedProfit) * 100))
      : 0
  const bpCount = acc.dealsWithBuyingPrice
  const bothCount = acc.dealsWithBothBuyAndMarket
  const avgBuyingCost = bpCount > 0 ? Math.round(acc.totalBuyingCost / bpCount) : 0
  const avgMarketProfit = bothCount > 0 ? Math.round(acc.totalRetailMargin / bothCount) : 0
  const avgEmiProfit = bothCount > 0 ? Math.round(acc.totalEmiChargeOnBuying / bothCount) : 0
  const avgCombinedProfit = bpCount > 0 ? Math.round(acc.totalTrueExpectedProfit / bpCount) : 0
  const trueDealProfits = (acc.trueDealProfits || [])
    .slice()
    .sort((a, b) => {
      const byDate = compareDateDesc(a.saleDate, b.saleDate)
      if (byDate !== 0) return byDate
      if (b.trueExpectedProfit !== a.trueExpectedProfit) return b.trueExpectedProfit - a.trueExpectedProfit
      return b.buyingPrice - a.buyingPrice
    })

  const projectedTrueBreakEven = buildBreakEven(
    acc.dealsWithBuyingPrice > 0,
    unrecoveredBuyingCost,
    avgMonthlyCollectionNonZero,
    refToday,
    currentMonthNum
  )

  const buyingSummary = {
    dealsWithBuyingPrice: acc.dealsWithBuyingPrice,
    dealsWithBothBuyAndMarket: bothCount,
    missingBuyingPriceCount: acc.missingBuyingPriceCustomers.length,
    missingBuyingPriceCustomers: acc.missingBuyingPriceCustomers,
    totalBuyingCost: acc.totalBuyingCost,
    netCapitalOutlaid: acc.netCapitalOutlaid,
    buyingTrackedDownPayment: acc.buyingTrackedDownPayment,
    buyingTrackedFinanced: acc.buyingTrackedFinanced,
    buyingTrackedCollected: acc.buyingTrackedCollected,
    buyingTrackedReturned: acc.buyingTrackedReturned,
    buyingTrackedExpectedReturn: acc.buyingTrackedExpectedReturn,
    unrecoveredBuyingCost,
    realizedTrueProfit,
    perDealRealizedTrueProfit: acc.perDealRealizedTrueProfit,
    trueProfitableDealsCount: acc.trueProfitableDealsCount,
    totalRetailMargin: acc.totalRetailMargin,
    totalEmiChargeOnBuying: acc.totalEmiChargeOnBuying,
    totalUnattributedTrueProfit: acc.totalUnattributedTrueProfit,
    totalTrueExpectedProfit: acc.totalTrueExpectedProfit,
    retailMarginSharePct,
    emiChargeSharePct,
    unattributedSharePct,
    retailMarginOnCostPct,
    emiChargeOnCostPct,
    combinedMarkupOnCostPct: marginOnBuyingCostPct,
    netMarginOnSalePct,
    trueRoiPct,
    marginOnBuyingCostPct,
    buyingCostRecoveredPct,
    proRataTrueProfitEarned: acc.proRataTrueProfitEarned,
    proRataTrueEarnedPct,
    pendingTrueProfit,
    overdueTrueProfitAtRisk: acc.overdueTrueProfitAtRisk,
    lossDealsCount: acc.lossDealsCount,
    avgBuyingCost,
    avgMarketProfit,
    avgEmiProfit,
    avgCombinedProfit,
    trueProfitMixSegments,
    trueDealProfits,
    projectedTrueBreakEven
  }

  const activeProRataProfit = Math.max(0, acc.proRataProfitEarned - acc.costFirstRealizedProfit)
  const pendingProfit = Math.max(0, expectedProfit - acc.proRataProfitEarned)
  const pendingOnTrackProfit = Math.max(0, pendingProfit - acc.overdueProfitAtRisk)
  const proRataEarnedPct = expectedProfit > 0 ? Math.min(100, Math.round((acc.proRataProfitEarned / expectedProfit) * 100)) : 0
  const costFirstRealizedPct = expectedProfit > 0 ? Math.min(100, Math.round((acc.costFirstRealizedProfit / expectedProfit) * 100)) : 0
  const pendingProfitPct = expectedProfit > 0 ? Math.max(0, 100 - proRataEarnedPct) : 0
  const profitShareOfEmiPct = acc.trackedFinanced > 0 ? Number(((expectedProfit / acc.trackedFinanced) * 100).toFixed(1)) : 0
  const profitPerThousandEmi = acc.trackedFinanced > 0 ? Math.round((expectedProfit / acc.trackedFinanced) * 1000) : 0
  const profitDenom = expectedProfit > 0 ? expectedProfit : 1
  const profitSegments = [
    {
      key: 'realized',
      label: 'Realized (cost-recovered)',
      amount: acc.costFirstRealizedProfit,
      pct: expectedProfit > 0 ? Math.round((acc.costFirstRealizedProfit / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((acc.costFirstRealizedProfit / profitDenom) * 100).toFixed(2)) : 0,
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
      amount: acc.overdueProfitAtRisk,
      pct: expectedProfit > 0 ? Math.round((acc.overdueProfitAtRisk / profitDenom) * 100) : 0,
      widthPct: expectedProfit > 0 ? Number(((acc.overdueProfitAtRisk / profitDenom) * 100).toFixed(2)) : 0,
      color: '#DC2626'
    }
  ]
  const topProfitDeals = acc.dealProfits
    .slice()
    .sort((a, b) => {
      const byDate = compareDateDesc(a.saleDate, b.saleDate)
      if (byDate !== 0) return byDate
      if (b.expectedProfit !== a.expectedProfit) return b.expectedProfit - a.expectedProfit
      return b.proRataEarned - a.proRataEarned
    })
    .slice(0, 5)

  const profitBreakdown = {
    expectedProfit,
    proRataProfitEarned: acc.proRataProfitEarned,
    costFirstRealizedProfit: acc.costFirstRealizedProfit,
    activeProRataProfit,
    pendingProfit,
    pendingOnTrackProfit,
    overdueProfitAtRisk: acc.overdueProfitAtRisk,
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

  return { investmentSummary, buyingSummary, profitBreakdown }
}

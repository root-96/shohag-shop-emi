import { describe, it, expect } from 'vitest'
import { computeCustomerLedger } from '../src/utils/ledger.js'
import { computeBusinessStats, resolveStatsDateRange } from '../src/utils/stats.js'
import { createDemoDataset } from '../src/utils/demo.js'

describe('Stats date ranges & business metrics', () => {
  it('computes empty dataset stats safely', () => {
    const empty = computeBusinessStats([], [], '2026-12-17')
    expect(empty.totalCustomers).toBe(0)
    expect(empty.totalRemainingDue).toBe(0)
    expect(empty.collectionPct).toBe(0)
    expect(empty.parPct).toBe(0)
    expect(empty.avgInterestRate).toBeNull()
    expect(empty.monthlyCollections).toHaveLength(6)
    expect(empty.monthlyForecast).toHaveLength(6)
    expect(empty.buyingSummary.dealsWithBuyingPrice).toBe(0)
    expect(empty.buyingSummary.missingBuyingPriceCount).toBe(0)
    expect(empty.buyingSummary.totalBuyingCost).toBe(0)
    expect(empty.collectionsTimeline.length).toBeGreaterThanOrEqual(18)
    expect(empty.forecastTimeline.length).toBeGreaterThanOrEqual(23)
  })

  it('computes demo investment, profit, buyingSummary, and timelines', () => {
    const seed = createDemoDataset('2026-12-17')
    const ledgers = seed.customers.map((c) => computeCustomerLedger(c, seed.payments, '2026-12-17'))
    const stats = computeBusinessStats(ledgers, seed.payments, '2026-12-17')

    expect(stats.totalCustomers).toBe(5)
    expect(stats.activeCount).toBe(4)
    expect(stats.paidCount).toBe(1)
    expect(stats.totalFinanced).toBe(147000)
    expect(stats.totalCollected).toBe(23565)
    expect(stats.totalRemainingDue).toBe(123435)
    expect(stats.collectionPct).toBe(16)
    expect(stats.totalBookValue).toBe(stats.totalDownPayment + stats.totalFinanced)

    expect(stats.investmentSummary.dealsWithMarketPrice).toBe(5)
    expect(stats.investmentSummary.totalMarketPrice).toBe(158500)
    expect(stats.investmentSummary.expectedProfit).toBe(23800)
    expect(stats.investmentSummary.roiPct).toBe(19.3)

    expect(stats.profitBreakdown.proRataProfitEarned).toBe(3369)
    expect(stats.profitBreakdown.costFirstRealizedProfit).toBe(2000)
    expect(stats.profitBreakdown.profitSegments.reduce((s, seg) => s + seg.amount, 0)).toBe(23800)

    expect(stats.buyingSummary.dealsWithBuyingPrice).toBe(4)
    expect(stats.buyingSummary.missingBuyingPriceCount).toBe(1)
    expect(stats.buyingSummary.missingBuyingPriceCustomers[0].customerName).toBe('Sadia Akter')
    expect(stats.buyingSummary.totalBuyingCost).toBe(119000)
    expect(stats.buyingSummary.netCapitalOutlaid).toBe(88700)
    expect(stats.buyingSummary.totalTrueExpectedProfit).toBe(40300)
    expect(stats.buyingSummary.trueRoiPct).toBe(45.4)
    expect(
      stats.buyingSummary.totalRetailMargin +
        stats.buyingSummary.totalEmiChargeOnBuying +
        stats.buyingSummary.totalUnattributedTrueProfit
    ).toBe(stats.buyingSummary.totalTrueExpectedProfit)
    expect(stats.buyingSummary.retailMarginSharePct + stats.buyingSummary.emiChargeSharePct).toBe(100)
    expect(stats.buyingSummary.trueDealProfits).toHaveLength(4)
    const saleDates = stats.buyingSummary.trueDealProfits.map((d) => d.saleDate)
    expect(saleDates).toEqual([...saleDates].sort((a, b) => (a > b ? -1 : a < b ? 1 : 0)))
    const marketDates = stats.profitBreakdown.dealProfits.map((d) => d.saleDate)
    expect(marketDates).toEqual([...marketDates].sort((a, b) => (a > b ? -1 : a < b ? 1 : 0)))
    expect(stats.buyingSummary.trueProfitMixSegments.map((seg) => seg.key)).toEqual(['market_margin', 'emi_charge'])
    expect(stats.buyingSummary.proRataTrueProfitEarned).toBeGreaterThan(0)
    expect(stats.buyingSummary.pendingTrueProfit).toBe(
      stats.buyingSummary.totalTrueExpectedProfit - stats.buyingSummary.proRataTrueProfitEarned
    )
    expect(stats.buyingSummary.lossDealsCount).toBe(0)

    expect(stats.collectionsTimeline.reduce((s, m) => s + m.amount, 0)).toBe(23565)
    expect(stats.forecastTimeline.reduce((s, m) => s + m.expected, 0)).toBe(stats.totalRemainingDue)
    expect(stats.riskCustomers).toHaveLength(3)

    // Sales & Profit timeline reconciles with buyingSummary totals
    expect(stats.salesProfitTimeline.reduce((s, m) => s + m.buyingCost, 0)).toBe(stats.buyingSummary.totalBuyingCost)
    expect(stats.salesProfitTimeline.reduce((s, m) => s + m.combinedProfit, 0)).toBe(stats.buyingSummary.totalTrueExpectedProfit)
    expect(stats.salesProfitTimeline.reduce((s, m) => s + m.dealsCount, 0)).toBe(5)

    // Capital deployed timeline ends at unrecoveredBuyingCost
    const lastCap = stats.capitalTimeline[stats.capitalTimeline.length - 1]
    expect(lastCap.cumulativeTiedUp).toBe(stats.buyingSummary.unrecoveredBuyingCost)

    // Capital at Risk covers overdue buy-tracked deals (Rafiqul Islam + Kamrul Hasan)
    // Rafiqul: 26500 - (6500 + 3000) = 17000; Kamrul: 49500 - (11700 + 0) = 37800 => 54800
    expect(stats.capitalAtRisk.count).toBe(2)
    expect(stats.capitalAtRisk.amount).toBe(54800)

    // Period profit responds to bounded date ranges
    const monthStats = computeBusinessStats(ledgers, seed.payments, '2026-12-17', { preset: 'this_month' })
    expect(stats.periodSummary.bookedCombinedProfit).toBe(stats.buyingSummary.totalTrueExpectedProfit)
    expect(stats.periodSummary.bookedSellValue - stats.periodSummary.bookedBuyingCost).toBe(
      stats.periodSummary.bookedCombinedProfit
    )
    expect(monthStats.periodSummary.bookedCombinedProfit).toBe(0)
    expect(monthStats.periodSummary.bookedBuyingCost).toBe(0)
    expect(monthStats.periodSummary.bookedSellValue).toBe(0)
    expect(monthStats.periodSummary.collectedTrueProfit).toBeLessThan(stats.periodSummary.collectedTrueProfit)
    expect(monthStats.periodSummary.collectedTrueProfit).toBeGreaterThan(0)
  })

  it('handles mixed tracked/untracked deals cleanly', () => {
    const customers = [
      { id: 'm1', name: 'Tracked', product: 'Phone', buyingPrice: 8500, marketPrice: 10000, downPayment: 2000, totalDue: 9600, months: 4, lmonthPct: 75, saleDate: '2026-10-01', firstDueDate: '2026-11-01' },
      { id: 'm2', name: 'Untracked', product: 'TV', marketPrice: 0, downPayment: 1000, totalDue: 5000, months: 5, lmonthPct: 75, saleDate: '2026-11-01', firstDueDate: '2026-12-01' }
    ]
    const payments = [
      { id: 'mp1', customerId: 'm1', amount: 9600, paymentDate: '2026-11-10', method: 'Cash', createdAt: '2026-11-10T10:00:00Z' },
      { id: 'mp2', customerId: 'm2', amount: 2000, paymentDate: '2026-12-05', method: 'bKash', createdAt: '2026-12-05T10:00:00Z' }
    ]
    const ledgers = customers.map((c) => computeCustomerLedger(c, payments, '2026-12-17'))
    const s = computeBusinessStats(ledgers, payments, '2026-12-17')
    expect(s.buyingSummary.dealsWithBuyingPrice).toBe(1)
    expect(s.buyingSummary.missingBuyingPriceCount).toBe(1)
    expect(s.buyingSummary.totalBuyingCost).toBe(8500)
    expect(s.buyingSummary.totalRetailMargin).toBe(1500)
    expect(s.buyingSummary.totalTrueExpectedProfit).toBe(3100)
    expect(s.buyingSummary.trueRoiPct).toBe(47.7)
    expect(s.buyingSummary.realizedTrueProfit).toBe(3100)
  })

  it('flags negative market margin / loss deals and reconciles unattributed profit when marketPrice is blank', () => {
    const customers = [
      { id: 'l1', name: 'LossDeal', product: 'Phone', buyingPrice: 12000, marketPrice: 11000, downPayment: 2000, totalDue: 9500, months: 3, lmonthPct: 75, saleDate: '2026-11-01', firstDueDate: '2026-12-01' },
      { id: 'l2', name: 'NoMarket', product: 'Fan', buyingPrice: 3000, marketPrice: 0, downPayment: 500, totalDue: 3500, months: 2, lmonthPct: 100, saleDate: '2026-11-01', firstDueDate: '2026-12-01' }
    ]
    const ledgers = customers.map((c) => computeCustomerLedger(c, [], '2026-12-17'))
    const s = computeBusinessStats(ledgers, [], '2026-12-17')
    expect(s.buyingSummary.lossDealsCount).toBe(1)
    expect(s.buyingSummary.totalRetailMargin).toBe(-1000)
    expect(s.buyingSummary.totalEmiChargeOnBuying).toBe(500)
    expect(s.buyingSummary.totalUnattributedTrueProfit).toBe(1000)
    expect(
      s.buyingSummary.totalRetailMargin +
        s.buyingSummary.totalEmiChargeOnBuying +
        s.buyingSummary.totalUnattributedTrueProfit
    ).toBe(s.buyingSummary.totalTrueExpectedProfit)
  })

  it('resolves date ranges including Jan rollover, leap years, and inverted custom dates', () => {
    expect(resolveStatsDateRange('all', '', '', '2026-12-17').isBounded).toBe(false)
    expect(resolveStatsDateRange('today', '', '', '2026-12-17').prevFrom).toBe('2026-12-16')
    expect(resolveStatsDateRange('7d', '', '', '2026-12-17').from).toBe('2026-12-11')
    expect(resolveStatsDateRange('30d', '', '', '2026-12-17').from).toBe('2026-11-18')
    expect(resolveStatsDateRange('last_month', '', '', '2026-01-15')).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31'
    })
    expect(resolveStatsDateRange('this_year', '', '', '2024-02-29')).toMatchObject({
      prevFrom: '2023-01-01',
      prevTo: '2023-02-28'
    })
    expect(resolveStatsDateRange('custom', '2026-12-20', '2026-12-10', '2026-12-17')).toMatchObject({
      from: '2026-12-10',
      to: '2026-12-20',
      days: 11
    })
  })
})

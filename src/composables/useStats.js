import { computed, ref } from 'vue'
import { buildCsvBlob, copyTextToClipboard, triggerBlobDownload } from '../utils/browser.js'
import { DEFAULT_SHOP_NAME } from '../utils/constants.js'
import { addDaysIso, formatShortDate } from '../utils/date.js'
import { formatTaka } from '../utils/format.js'
import { computeBusinessStats, resolveStatsDateRange } from '../utils/stats.js'

export function createStatsStore({
  today,
  ledgers,
  activePayments,
  metrics,
  settings,
  modeLabel,
  filter,
  activeTab,
  showToast
}) {
  const statsRangePreset = ref('all')
  const statsCustomFrom = ref('')
  const statsCustomTo = ref('')
  const statsSubTab = ref('overview')

  function selectStatsPreset(presetId) {
    statsRangePreset.value = presetId
    if (presetId === 'custom') {
      if (!statsCustomFrom.value && !statsCustomTo.value) {
        statsCustomFrom.value = addDaysIso(today.value, -29)
        statsCustomTo.value = today.value
      }
    } else {
      const resolved = resolveStatsDateRange(presetId, '', '', today.value)
      statsCustomFrom.value = resolved.from
      statsCustomTo.value = resolved.to
    }
  }
  function onStatsCustomDateInput() {
    statsRangePreset.value = 'custom'
  }
  function resetStatsDateRange() {
    selectStatsPreset('all')
  }

  const businessStats = computed(() =>
    computeBusinessStats(ledgers.value, activePayments.value, today.value, {
      preset: statsRangePreset.value,
      from: statsCustomFrom.value,
      to: statsCustomTo.value
    })
  )

  function jumpToStatusFilter(filterKey) {
    filter.value = filterKey || 'all'
    activeTab.value = 'customers'
  }

  function jumpToOverdue() {
    filter.value = metrics.value.overdueCount > 0 ? 'overdue' : 'all'
    activeTab.value = 'customers'
  }

  async function copyStatsSnapshot() {
    const s = businessStats.value
    const inv = s.investmentSummary || {}
    const bs = s.buyingSummary || {}
    const pb = s.profitBreakdown || {}
    const car = s.capitalAtRisk || {}
    const shopName = (settings.shopName || DEFAULT_SHOP_NAME).trim()
    const lines = [
      `*${shopName}* — EMI Stats Snapshot (${formatShortDate(today.value)})`,
      `Mode: ${modeLabel.value} | Customers: ${s.totalCustomers} (${s.activeCount} active, ${s.paidCount} paid off)`,
      `Remaining Due: ৳ ${formatTaka(s.totalRemainingDue)} | Due Till Today: ৳ ${formatTaka(s.totalDueTillToday)}`,
      `Overdue: ৳ ${formatTaka(s.totalOverdue)} (${s.overdueCount} accts, PAR ${s.parPct}%)`,
      `${s.dateRange.label} Collected: ৳ ${formatTaka(s.periodSummary.collectedAmount)} (${s.periodSummary.collectedCount} payments)`
    ]
    if (bs.dealsWithBuyingPrice > 0) {
      lines.push(
        `${s.dateRange.label} Profit: Booked ৳ ${formatTaka(s.periodSummary.bookedCombinedProfit)} (${s.periodSummary.bookedTrackedCount} deals) | Collected True Profit ৳ ${formatTaka(s.periodSummary.collectedTrueProfit)}`
      )
      lines.push(
        `Internal Buying Cost (${bs.dealsWithBuyingPrice}/${s.totalCustomers} tracked): Buy Cost ৳ ${formatTaka(bs.totalBuyingCost)} | Net Outlaid ৳ ${formatTaka(bs.netCapitalOutlaid)} | Capital at Risk ৳ ${formatTaka(car.amount || 0)} (${car.count || 0} overdue deals)`
      )
      lines.push(
        `Market Sale Profit: ৳ ${formatTaka(bs.totalRetailMargin)} (${bs.retailMarginSharePct}%) | EMI Charge Profit: ৳ ${formatTaka(bs.totalEmiChargeOnBuying)} (${bs.emiChargeSharePct}%) | Combined Profit: ৳ ${formatTaka(bs.totalTrueExpectedProfit)} (True ROI +${bs.trueRoiPct}%)`
      )
      lines.push(
        `True Profit Status: Pro-Rata Earned ৳ ${formatTaka(bs.proRataTrueProfitEarned)} (${bs.proRataTrueEarnedPct}%) | Realized Above Buy Cost ৳ ${formatTaka(bs.perDealRealizedTrueProfit)}`
      )
    }
    if (inv.dealsWithMarketPrice > 0) {
      lines.push(
        `Investment & Profit (${inv.dealsWithMarketPrice} tracked): Market ৳ ${formatTaka(inv.totalMarketPrice)} | Invested ৳ ${formatTaka(inv.totalPrincipalInvested)} | Cash Returned ৳ ${formatTaka(inv.cashReturnedOnTracked)} (${inv.capitalRecoveredPct}%)`
      )
      lines.push(
        `Expected Profit: ৳ ${formatTaka(pb.expectedProfit)} (ROI +${inv.roiPct}%) | Pro-Rata Earned: ৳ ${formatTaka(pb.proRataProfitEarned)} | Realized: ৳ ${formatTaka(pb.costFirstRealizedProfit)}`
      )
      if (inv.projectedBreakEven) {
        lines.push(`Est. Break-Even: ~${inv.projectedBreakEven.months}m (${inv.projectedBreakEven.targetLabel})`)
      }
    }
    const text = lines.join('\n')
    await copyTextToClipboard(text)
    showToast('Stats summary copied', 'success')
  }

  const dailyClosingSummary = computed(() => {
    const todayStr = today.value
    const tomorrowIso = addDaysIso(todayStr, 1)
    let paymentsTodayCount = 0
    for (let i = 0; i < activePayments.value.length; i++) {
      if (activePayments.value[i].paymentDate === todayStr) paymentsTodayCount++
    }
    let dueTomorrowCount = 0
    let dueTomorrowTotal = 0
    for (let i = 0; i < ledgers.value.length; i++) {
      const sched = ledgers.value[i].schedule || []
      let hit = 0
      for (let j = 0; j < sched.length; j++) {
        if (sched[j].due > 0 && sched[j].dueDate === tomorrowIso) hit += sched[j].due
      }
      if (hit > 0) {
        dueTomorrowCount++
        dueTomorrowTotal += hit
      }
    }
    const collectedToday = metrics.value.collectedToday || 0
    const overdueCount = metrics.value.overdueCount || 0
    const overdueTotal = metrics.value.overdueTotal || 0
    const shopName = (settings.shopName || DEFAULT_SHOP_NAME).trim()
    const text = [
      `*${shopName}* — Daily Closing (${formatShortDate(todayStr)})`,
      `Collected today: ৳ ${formatTaka(collectedToday)} (${paymentsTodayCount} ${paymentsTodayCount === 1 ? 'payment' : 'payments'})`,
      `Overdue: ${overdueCount} ${overdueCount === 1 ? 'account' : 'accounts'} · ৳ ${formatTaka(overdueTotal)}`,
      `Due tomorrow (${formatShortDate(tomorrowIso)}): ${dueTomorrowCount} ${dueTomorrowCount === 1 ? 'account' : 'accounts'} · ৳ ${formatTaka(dueTomorrowTotal)}`
    ].join('\n')
    return {
      todayIso: todayStr,
      tomorrowIso,
      collectedToday,
      paymentsTodayCount,
      overdueCount,
      overdueTotal,
      dueTomorrowCount,
      dueTomorrowTotal,
      text
    }
  })

  const dailyClosingWhatsAppUrl = computed(
    () => `https://wa.me/?text=${encodeURIComponent(dailyClosingSummary.value.text)}`
  )

  async function copyDailyClosingSummary() {
    await copyTextToClipboard(dailyClosingSummary.value.text)
    showToast('Daily closing summary copied', 'success')
  }

  function exportStatsCsv() {
    const s = businessStats.value
    const inv = s.investmentSummary || {}
    const bs = s.buyingSummary || {}
    const pb = s.profitBreakdown || {}
    const car = s.capitalAtRisk || {}
    const rows = [
      ['Section', 'Metric / Customer', 'Value / Item', 'Extra', 'Notes'],
      ['Summary', 'As of', formatShortDate(today.value), modeLabel.value, settings.shopName || DEFAULT_SHOP_NAME],
      ['Summary', 'Total Customers', s.totalCustomers, `${s.activeCount} active`, `${s.paidCount} paid off`],
      ['Summary', 'Total Remaining Due', s.totalRemainingDue, `Collection Rate ${s.collectionPct}%`, ''],
      ['Summary', 'Due Till Today', s.totalDueTillToday, `Overdue ${s.totalOverdue}`, `PAR ${s.parPct}%`],
      ['Summary', `Date Range (${s.dateRange.label}) Collected`, s.periodSummary.collectedAmount, `${s.periodSummary.collectedCount} payments`, `True profit collected ${s.periodSummary.collectedTrueProfit || 0}`],
      ['Summary (Internal)', `Date Range (${s.dateRange.label}) Profit Booked`, s.periodSummary.bookedCombinedProfit || 0, `${s.periodSummary.bookedTrackedCount || 0} tracked deals`, `Market ${s.periodSummary.bookedMarketProfit || 0} + EMI ${s.periodSummary.bookedEmiProfit || 0}`],
      ['Summary', 'Cash Value Sold (Market)', inv.totalMarketPrice || 0, `${inv.dealsWithMarketPrice || 0} tracked deals`, ''],
      ['Summary', 'Capital Invested', inv.totalPrincipalInvested || 0, `Cash returned ${inv.cashReturnedOnTracked || 0}`, `${inv.capitalRecoveredPct || 0}% recovered`],
      ['Summary', 'Expected EMI Profit', pb.expectedProfit || 0, `ROI +${inv.roiPct || 0}%`, `Pro-rata earned ${pb.proRataProfitEarned || 0}, Realized ${pb.costFirstRealizedProfit || 0}`],
      ['Summary (Internal)', 'Total Buying Cost', bs.totalBuyingCost || 0, `${bs.dealsWithBuyingPrice || 0} tracked deals`, `${bs.missingBuyingPriceCount || 0} missing`],
      ['Summary (Internal)', 'Capital at Risk (Buy Cost Exposed)', car.amount || 0, `${car.count || 0} overdue deals below buy cost`, `${car.pctOfBuyingCost || 0}% of total buy cost`],
      ['Summary (Internal)', 'Profit at Market Sale Price', bs.totalRetailMargin || 0, `${bs.retailMarginSharePct || 0}% of combined profit`, `${bs.retailMarginOnCostPct || 0}% on buy cost`],
      ['Summary (Internal)', 'Profit by EMI Charge', bs.totalEmiChargeOnBuying || 0, `${bs.emiChargeSharePct || 0}% of combined profit`, `${bs.emiChargeOnCostPct || 0}% on buy cost`],
      ['Summary (Internal)', 'Combined Total Profit', bs.totalTrueExpectedProfit || 0, `True ROI ${bs.trueRoiPct || 0}%`, `Net margin ${bs.netMarginOnSalePct || 0}% on total sale`],
      ['Summary (Internal)', 'True Profit Progress', bs.proRataTrueProfitEarned || 0, `${bs.proRataTrueEarnedPct || 0}% pro-rata earned`, `Realized above buy cost ${bs.perDealRealizedTrueProfit || 0}`],
      [],
      ['Customer', 'Phone', 'Item', 'Overdue Days', 'Remaining Due', 'Buy Price (Internal)', 'Market Profit', 'EMI Profit', 'Combined Profit', 'True ROI %']
    ]
    const trueById = Object.create(null)
    ;(bs.trueDealProfits || []).forEach((d) => {
      trueById[d.customerId] = d
    })
    ledgers.value.forEach((l) => {
      const td = trueById[l.customer.id]
      rows.push([
        l.customer.name,
        l.customer.phone || '',
        l.customer.product || '',
        l.overdueDays || 0,
        l.remainingDue || 0,
        td ? td.buyingPrice : '',
        td && td.retailMargin !== null ? td.retailMargin : '',
        td && td.emiChargeProfit !== null ? td.emiChargeProfit : '',
        td ? td.trueExpectedProfit : '',
        td ? `${td.trueRoiPct}%` : ''
      ])
    })
    const blob = buildCsvBlob(rows)
    triggerBlobDownload(blob, `shohag-stats-${today.value}.csv`, 1000)
    showToast('Stats CSV exported', 'success')
  }

  return {
    statsRangePreset,
    statsCustomFrom,
    statsCustomTo,
    statsSubTab,
    businessStats,
    dailyClosingSummary,
    dailyClosingWhatsAppUrl,
    copyDailyClosingSummary,
    selectStatsPreset,
    onStatsCustomDateInput,
    resetStatsDateRange,
    jumpToStatusFilter,
    jumpToOverdue,
    copyStatsSnapshot,
    exportStatsCsv
  }
}

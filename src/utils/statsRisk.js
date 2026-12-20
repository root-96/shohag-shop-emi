export function createAgingBuckets() {
  return [
    { key: 'd1_15', label: '1–15 days', amount: 0, count: 0, pct: 0 },
    { key: 'd16_30', label: '16–30 days', amount: 0, count: 0, pct: 0 },
    { key: 'd31_60', label: '31–60 days', amount: 0, count: 0, pct: 0 },
    { key: 'd60p', label: '60+ days', amount: 0, count: 0, pct: 0 }
  ]
}

export function finalizeAgingBuckets(agingBuckets, agingTotal) {
  for (let ab = 0; ab < agingBuckets.length; ab++) {
    agingBuckets[ab].pct = agingTotal > 0 ? Math.round((agingBuckets[ab].amount / agingTotal) * 100) : 0
  }
}

export function sortRiskCustomers(riskCustomers) {
  riskCustomers.sort((a, b) => {
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays
    if (b.overdueAmount !== a.overdueAmount) return b.overdueAmount - a.overdueAmount
    return b.remainingDue - a.remainingDue
  })
}

export function getTopDebtors(safeLedgers, limit = 5) {
  return safeLedgers
    .filter((l) => l.remainingDue > 0)
    .slice()
    .sort((a, b) => {
      if (b.remainingDue !== a.remainingDue) return b.remainingDue - a.remainingDue
      return b.dueTillToday - a.dueTillToday
    })
    .slice(0, limit)
}

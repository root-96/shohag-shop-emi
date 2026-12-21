import { formatCompactTaka, formatTaka } from './format.js'
import { makeAvgLinePlugin, makeBarValueLabelPlugin } from './chartHelpers.js'

export function buildSalesTrendChartConfig(salesTl, cfg) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  return {
    type: 'bar',
    data: {
      labels: salesTl.map((m) => m.shortWithYear),
      datasets: [
        {
          label: 'Market Sale Profit',
          data: salesTl.map((m) => m.marketProfit || 0),
          backgroundColor: palette.accent,
          borderRadius: 4,
          stack: 'profit',
          yAxisID: 'y',
          order: 2
        },
        {
          label: 'EMI Charge Profit',
          data: salesTl.map((m) => m.emiProfit || 0),
          backgroundColor: palette.profit,
          borderRadius: 4,
          stack: 'profit',
          yAxisID: 'y',
          order: 2
        },
        {
          type: 'line',
          label: 'Buying Cost',
          data: salesTl.map((m) => m.buyingCost || 0),
          borderColor: palette.warn,
          backgroundColor: palette.warn,
          borderWidth: 2.25,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          tension: 0.3,
          fill: false,
          yAxisID: 'y1',
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animDuration },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 10, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? salesTl[idx] : null
              return row ? `${row.fullLabel}${row.isCurrentMonth ? ' (Current)' : ''}` : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? salesTl[idx] : null
              if (!row) return ''
              return [
                `Deals sold: ${row.dealsCount} (${row.buyTrackedCount} with buy price)`,
                `Combined profit: ৳ ${formatTaka(row.combinedProfit)}`
              ]
            }
          }
        }
      },
      scales: {
        x: { stacked: true, grid: { display: false }, border: { color: palette.grid }, ticks: { color: palette.inkMuted, font: commonFont } },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        },
        y1: {
          position: 'right',
          beginAtZero: true,
          grid: { drawOnChartArea: false },
          border: { display: false },
          ticks: { color: palette.warn, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  }
}

export function buildDualProfitChartConfig(dualDeals, cfg) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  return {
    type: 'bar',
    data: {
      labels: dualDeals.map((d) => d.customerName),
      datasets: [
        {
          label: 'Market Sale Profit',
          data: dualDeals.map((d) => d.retailMargin || 0),
          backgroundColor: palette.accent,
          borderRadius: 4,
          barThickness: 18
        },
        {
          label: 'EMI Charge Profit',
          data: dualDeals.map((d) => d.emiChargeProfit || 0),
          backgroundColor: palette.profit,
          borderRadius: 4,
          barThickness: 18
        }
      ]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animDuration },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 10, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.x)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const d = idx >= 0 ? dualDeals[idx] : null
              if (!d) return ''
              return [
                `Buy Price: ৳ ${formatTaka(d.buyingPrice)} · Sell: ৳ ${formatTaka(d.totalSellPrice)}`,
                `Combined Profit: ৳ ${formatTaka(d.trueExpectedProfit)} (ROI ${d.trueRoiPct >= 0 ? '+' : ''}${d.trueRoiPct}%)`
              ]
            }
          }
        }
      },
      scales: {
        x: {
          stacked: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        },
        y: {
          stacked: true,
          grid: { display: false },
          border: { display: false },
          ticks: { color: palette.ink, font: { family: commonFont.family, size: 11, weight: '600' } }
        }
      }
    }
  }
}

export function buildInvestmentChartConfig(inv, cfg) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  return {
    type: 'bar',
    data: {
      labels: ['Cash Value Sold', 'Capital Invested', 'Cash Returned', 'Expected Return', 'Expected Profit'],
      datasets: [
        {
          label: 'Amount (BDT)',
          data: [
            inv.totalMarketPrice,
            inv.totalPrincipalInvested,
            inv.cashReturnedOnTracked,
            inv.totalExpectedReturn,
            inv.expectedProfit
          ],
          backgroundColor: [palette.slate, palette.warnBg, palette.profit, palette.accent, palette.teal],
          borderRadius: 6,
          barThickness: 20
        }
      ]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animDuration },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...commonTooltip,
          callbacks: {
            label(ctx) { return ` ৳ ${formatTaka(ctx.parsed.x)}` }
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        },
        y: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: palette.ink, font: { family: commonFont.family, size: 11, weight: '600' } }
        }
      }
    }
  }
}

export function buildProfitSplitChartConfig(activeProfitSegs, cfg) {
  const { palette, commonTooltip, animDuration } = cfg
  return {
    type: 'doughnut',
    data: {
      labels: activeProfitSegs.map((seg) => seg.label),
      datasets: [
        {
          data: activeProfitSegs.map((seg) => seg.amount),
          backgroundColor: activeProfitSegs.map((seg) => seg.color),
          borderWidth: 2,
          borderColor: palette.surface,
          hoverOffset: 5
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      animation: { duration: animDuration },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...commonTooltip,
          callbacks: {
            label(ctx) {
              const seg = activeProfitSegs[ctx.dataIndex]
              return ` ${seg.label}: ৳ ${formatTaka(seg.amount)} (${seg.pct}%)`
            }
          }
        }
      }
    }
  }
}

export function buildProRataTrendChartConfig(mcList, cfg) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  return {
    type: 'bar',
    data: {
      labels: mcList.map((m) => m.shortLabel),
      datasets: [
        {
          label: 'Principal Recovered',
          data: mcList.map((m) => m.principalCollected || 0),
          backgroundColor: palette.accentSoft,
          borderColor: palette.accent,
          borderWidth: 1,
          borderRadius: 4,
          stack: 'emi',
          yAxisID: 'y',
          order: 2
        },
        {
          label: 'Pro-Rata Profit',
          data: mcList.map((m) => m.profitCollected || 0),
          backgroundColor: palette.profit,
          borderRadius: 4,
          stack: 'emi',
          yAxisID: 'y',
          order: 2
        },
        {
          type: 'line',
          label: 'Cumulative Profit',
          data: mcList.map((m) => m.cumulativeProfit || 0),
          borderColor: palette.teal,
          backgroundColor: palette.teal,
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          tension: 0.32,
          fill: false,
          yAxisID: 'y1',
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animDuration },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 10, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              return idx >= 0 && mcList[idx] ? mcList[idx].fullLabel : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? mcList[idx] : null
              if (!row) return ''
              const trackedMonth = (row.principalCollected || 0) + (row.profitCollected || 0)
              if (trackedMonth <= 0) return ''
              const sharePct = Number(((row.profitCollected / trackedMonth) * 100).toFixed(1))
              return `Profit share: ${sharePct}% of month's tracked EMI`
            }
          }
        }
      },
      scales: {
        x: { stacked: true, grid: { display: false }, border: { color: palette.grid }, ticks: { color: palette.inkMuted, font: commonFont } },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        },
        y1: {
          position: 'right',
          beginAtZero: true,
          grid: { drawOnChartArea: false },
          border: { display: false },
          ticks: { color: palette.teal, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  }
}

export function buildCollectionsChartConfig({ colTl, avgMonthly, style, zoom, selColYm, cfg, onBarClick }) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  const targetType = style === 'line' ? 'line' : 'bar'
  const plugins = [makeAvgLinePlugin(palette, avgMonthly, 'Avg')]
  if (style === 'bar') plugins.push(makeBarValueLabelPlugin(palette))

  return {
    type: targetType,
    plugins,
    data: {
      labels: colTl.map((m) => m.shortWithYear),
      datasets:
        style === 'line'
          ? [
              {
                label: 'Total Collected',
                data: colTl.map((m) => m.amount),
                borderColor: palette.profit,
                backgroundColor: palette.profitSoft,
                borderWidth: 2.5,
                fill: true,
                tension: 0.32,
                pointRadius: colTl.map((m) => (m.ym === selColYm ? 5 : m.amount > 0 ? 3 : 1.5)),
                pointHoverRadius: 6,
                pointBackgroundColor: colTl.map((m) => (m.ym === selColYm ? palette.accent : palette.profit))
              }
            ]
          : [
              {
                label: 'Collected',
                data: colTl.map((m) => m.amount),
                backgroundColor: colTl.map((m) => (m.ym === selColYm ? palette.profit : palette.profitSoft)),
                borderColor: palette.profit,
                borderWidth: colTl.map((m) => (m.ym === selColYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              }
            ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      animation: { duration: animDuration },
      onClick: onBarClick,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 8, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? colTl[idx] : null
              return row ? row.fullLabel + (row.isCurrentMonth ? ' (Current)' : '') : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? colTl[idx] : null
              if (!row) return ''
              const lines = [`Total: ৳ ${formatTaka(row.amount)} (${row.count} ${row.count === 1 ? 'payment' : 'payments'})`]
              if (row.profitCollected > 0) lines.push(`Est. Profit: ৳ ${formatTaka(row.profitCollected)}`)
              if (row.prevMonthDeltaPct !== null) lines.push(`vs prev month: ${row.prevMonthDeltaPct >= 0 ? '+' : ''}${row.prevMonthDeltaPct}%`)
              return lines
            }
          }
        }
      },
      scales: {
        x: {
          stacked: style === 'bar',
          grid: { display: false },
          border: { color: palette.grid },
          ticks: {
            autoSkip: zoom === 'all',
            maxRotation: 0,
            color(ctx) {
              const row = colTl[ctx.index]
              if (row?.isCurrentMonth) return palette.accent
              if (row?.ym === selColYm) return palette.ink
              return palette.inkMuted
            },
            font(ctx) {
              const row = colTl[ctx.index]
              return { family: commonFont.family, size: 10.5, weight: row && (row.isCurrentMonth || row.ym === selColYm) ? '700' : '500' }
            }
          }
        },
        y: {
          stacked: style === 'bar',
          beginAtZero: true,
          suggestedMax: avgMonthly > 0 ? Math.round(avgMonthly * 1.2) : undefined,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  }
}

export function buildForecastChartConfig({ forTl, style, zoom, selForYm, cfg, onBarClick }) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  const targetType = style === 'line' ? 'line' : 'bar'
  return {
    type: targetType,
    plugins: style === 'bar' ? [makeBarValueLabelPlugin(palette)] : [],
    data: {
      labels: forTl.map((m) => m.shortWithYear),
      datasets:
        style === 'line'
          ? [
              {
                label: 'Remaining Due',
                data: forTl.map((m) => m.expected),
                borderColor: palette.accent,
                backgroundColor: palette.accentSoft,
                borderWidth: 2.5,
                fill: true,
                tension: 0.3,
                pointRadius: forTl.map((m) => (m.ym === selForYm ? 5 : m.expected > 0 ? 3 : 1.5)),
                pointHoverRadius: 6
              },
              {
                label: 'Already Paid',
                data: forTl.map((m) => m.paidAmount),
                borderColor: palette.profit,
                backgroundColor: 'transparent',
                borderDash: [4, 3],
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 2.5
              }
            ]
          : [
              {
                label: 'Paid',
                data: forTl.map((m) => m.paidAmount),
                backgroundColor: palette.profitSoft,
                borderColor: palette.profit,
                borderWidth: forTl.map((m) => (m.ym === selForYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              },
              {
                label: 'Overdue',
                data: forTl.map((m) => m.overdueAmount),
                backgroundColor: 'rgba(220, 38, 38, 0.78)',
                borderColor: palette.danger,
                borderWidth: forTl.map((m) => (m.ym === selForYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              },
              {
                label: 'Upcoming',
                data: forTl.map((m) => m.upcomingAmount),
                backgroundColor: forTl.map((m) => (m.ym === selForYm ? palette.accent : palette.accentSoft)),
                borderColor: palette.accent,
                borderWidth: forTl.map((m) => (m.ym === selForYm ? 1.5 : 0)),
                borderRadius: 4,
                maxBarThickness: 36
              }
            ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 18 } },
      animation: { duration: animDuration },
      onClick: onBarClick,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 8, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? forTl[idx] : null
              return row ? row.fullLabel + (row.isCurrentMonth ? ' (Current)' : '') : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? forTl[idx] : null
              if (!row) return ''
              const lines = [
                `Scheduled Total: ৳ ${formatTaka(row.scheduledTotal)}`,
                `Remaining Due: ৳ ${formatTaka(row.expected)} (${row.installments} unpaid / ${row.totalInstallments} EMIs)`
              ]
              if (row.collectionEfficiencyPct !== null) lines.push(`Collection efficiency: ${row.collectionEfficiencyPct}%`)
              return lines
            }
          }
        }
      },
      scales: {
        x: {
          stacked: style === 'bar',
          grid: { display: false },
          border: { color: palette.grid },
          ticks: {
            autoSkip: zoom === 'all',
            maxRotation: 0,
            color(ctx) {
              const row = forTl[ctx.index]
              if (row?.isCurrentMonth) return palette.accent
              if (row?.ym === selForYm) return palette.ink
              return palette.inkMuted
            },
            font(ctx) {
              const row = forTl[ctx.index]
              return { family: commonFont.family, size: 10.5, weight: row && (row.isCurrentMonth || row.ym === selForYm) ? '700' : '500' }
            }
          }
        },
        y: {
          stacked: style === 'bar',
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  }
}

export function buildCapitalChartConfig(capTl, cfg) {
  const { palette, commonFont, commonTooltip, animDuration } = cfg
  return {
    type: 'bar',
    data: {
      labels: capTl.map((m) => m.shortWithYear),
      datasets: [
        {
          label: 'Cash Out (Buy Cost)',
          data: capTl.map((m) => m.cashOut || 0),
          backgroundColor: palette.warnBg,
          borderRadius: 4,
          maxBarThickness: 28,
          order: 2
        },
        {
          label: 'Cash Back (Down + EMI)',
          data: capTl.map((m) => m.cashBack || 0),
          backgroundColor: palette.profit,
          borderRadius: 4,
          maxBarThickness: 28,
          order: 2
        },
        {
          type: 'line',
          label: 'Capital Tied Up',
          data: capTl.map((m) => m.cumulativeTiedUp || 0),
          borderColor: palette.accent,
          backgroundColor: palette.accent,
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          tension: 0.3,
          fill: false,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animDuration },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.inkMuted, boxWidth: 10, boxHeight: 10, padding: 10, font: commonFont }
        },
        tooltip: {
          ...commonTooltip,
          mode: 'index',
          intersect: false,
          callbacks: {
            title(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? capTl[idx] : null
              return row ? `${row.fullLabel}${row.isCurrentMonth ? ' (Current)' : ''}` : ''
            },
            label(ctx) { return ` ${ctx.dataset.label}: ৳ ${formatTaka(ctx.parsed.y)}` },
            footer(items) {
              const idx = items?.[0] ? items[0].dataIndex : -1
              const row = idx >= 0 ? capTl[idx] : null
              if (!row) return ''
              const lines = []
              if (row.cashBack > 0) {
                lines.push(`Cash Back split: Down ৳ ${formatTaka(row.downBack)} + EMI ৳ ${formatTaka(row.emiBack)}`)
              }
              lines.push(`Net flow: ${row.netFlow >= 0 ? '+' : ''}৳ ${formatTaka(row.netFlow)}`)
              lines.push(`Tied up (cumulative): ৳ ${formatTaka(row.cumulativeTiedUp)}`)
              return lines
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false }, border: { color: palette.grid }, ticks: { color: palette.inkMuted, font: commonFont } },
        y: {
          beginAtZero: true,
          grid: { color: palette.grid },
          border: { display: false },
          ticks: { color: palette.inkMuted, font: commonFont, callback: (v) => `৳ ${formatCompactTaka(v)}` }
        }
      }
    }
  }
}

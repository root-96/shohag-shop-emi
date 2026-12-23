import { formatCompactTaka } from './format.js'

export function getChartPalette(isDark) {
  if (isDark) {
    return {
      ink: '#F1F5F9',
      inkMuted: '#B0BEC5',
      grid: 'rgba(148, 163, 184, 0.16)',
      surface: '#232F3E',
      tooltipBg: '#0F172A',
      tooltipText: '#F8FAFC',
      tooltipBorder: '#334155',
      profit: '#4ADE80',
      profitSoft: 'rgba(74, 222, 128, 0.42)',
      accent: '#38BDF8',
      accentSoft: 'rgba(56, 189, 248, 0.42)',
      warn: '#FBBF24',
      warnBg: 'rgba(251, 191, 36, 0.85)',
      danger: '#F87171',
      slate: '#94A3B8',
      teal: '#2DD4BF'
    }
  }
  return {
    ink: '#0F1B33',
    inkMuted: '#475569',
    grid: 'rgba(15, 27, 51, 0.08)',
    surface: '#FFFFFF',
    tooltipBg: '#0F1B33',
    tooltipText: '#FFFFFF',
    tooltipBorder: '#1E293B',
    profit: '#16A34A',
    profitSoft: 'rgba(22, 163, 74, 0.42)',
    accent: '#0284C7',
    accentSoft: 'rgba(2, 132, 199, 0.42)',
    warn: '#D97706',
    warnBg: 'rgba(217, 119, 6, 0.88)',
    danger: '#DC2626',
    slate: '#64748B',
    teal: '#0D9488'
  }
}

export function getChartCommon(isDark, animate = true) {
  const palette = getChartPalette(isDark)
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const animDuration = animate === false || prefersReduced ? 0 : 240
  const commonFont = {
    family: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    size: 11
  }
  const commonTooltip = {
    backgroundColor: palette.tooltipBg,
    titleColor: palette.tooltipText,
    bodyColor: palette.tooltipText,
    footerColor: palette.tooltipText,
    borderColor: palette.tooltipBorder,
    borderWidth: 1,
    padding: 10,
    cornerRadius: 8
  }
  return { palette, animDuration, commonFont, commonTooltip }
}

export function makeBarValueLabelPlugin(palette) {
  return {
    id: 'barValueLabelPlugin',
    afterDatasetsDraw(chart) {
      if (!chart || chart.config.type !== 'bar') return
      const cCtx = chart.ctx
      const metaList = chart.data.datasets.map((_ds, idx) => chart.getDatasetMeta(idx))
      if (!metaList.length) return
      const firstVisibleMeta = metaList.find((m) => !m.hidden && m.data && m.data.length > 0)
      if (!firstVisibleMeta) return
      const pointCount = firstVisibleMeta.data.length
      cCtx.save()
      cCtx.fillStyle = palette.ink
      cCtx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif'
      cCtx.textAlign = 'center'
      cCtx.textBaseline = 'bottom'
      for (let i = 0; i < pointCount; i++) {
        let sum = 0
        let topY = chart.chartArea ? chart.chartArea.bottom : 200
        let xPos = 0
        let barW = 0
        for (let d = 0; d < metaList.length; d++) {
          const m = metaList[d]
          if (m.hidden || !m.data || !m.data[i]) continue
          const val = Number(chart.data.datasets[d].data[i]) || 0
          if (val > 0) {
            sum += val
            const el = m.data[i]
            if (el.y < topY) topY = el.y
            xPos = el.x
            if (el.width > barW) barW = el.width
          }
        }
        if (sum > 0 && barW >= 20) {
          cCtx.fillText(`৳${formatCompactTaka(sum)}`, xPos, Math.max(12, topY - 4))
        }
      }
      cCtx.restore()
    }
  }
}

export function makeAvgLinePlugin(palette, avgVal, labelText) {
  return {
    id: 'avgLinePlugin',
    afterDraw(chart) {
      if (!avgVal || avgVal <= 0 || !chart.scales?.y || !chart.chartArea) return
      const yPx = chart.scales.y.getPixelForValue(avgVal)
      if (yPx < chart.chartArea.top || yPx > chart.chartArea.bottom) return
      const cCtx = chart.ctx
      cCtx.save()
      cCtx.strokeStyle = palette.inkMuted
      cCtx.globalAlpha = 0.55
      cCtx.setLineDash([4, 4])
      cCtx.lineWidth = 1.25
      cCtx.beginPath()
      cCtx.moveTo(chart.chartArea.left, yPx)
      cCtx.lineTo(chart.chartArea.right, yPx)
      cCtx.stroke()
      cCtx.globalAlpha = 0.92
      cCtx.font = '600 10px "Plus Jakarta Sans", system-ui, sans-serif'
      const textW = cCtx.measureText(labelText).width
      const padX = 4
      const labelX = chart.chartArea.left + 4
      const labelBottom = Math.max(chart.chartArea.top + 14, yPx - 3)
      cCtx.fillStyle = palette.surface
      cCtx.fillRect(labelX - 1, labelBottom - 12, textW + padX * 2, 13)
      cCtx.fillStyle = palette.inkMuted
      cCtx.textAlign = 'left'
      cCtx.textBaseline = 'bottom'
      cCtx.fillText(labelText, labelX + padX - 1, labelBottom)
      cCtx.restore()
    }
  }
}

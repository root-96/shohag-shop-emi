import { formatShortDate, todayIso } from './date.js'
import { formatTaka, getCustomerTotalEmiPrice, normalizeBdPhone } from './format.js'
import { getReceiptStrings } from './receipt.js'

export function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      reject(new Error('Canvas image export not supported'))
      return
    }
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not generate image'))
      },
      mimeType,
      quality
    )
  })
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export async function renderReceiptToCanvas(opts) {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {}
  }
  const shopName = (opts.shopName || 'Shohag Shop').trim()
  const { customer, ledger, payment } = opts
  const mode = opts.mode || 'ledger'
  const refDate = opts.today || todayIso()
  const s = getReceiptStrings(opts.lang)
  const fontFamily = "'Plus Jakarta Sans', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, sans-serif"

  const W = 480
  const scale = 2
  const M = 18
  const cardX = M
  const cardY = M
  const cardW = W - M * 2
  const P = 18
  const x0 = cardX + P
  const x1 = cardX + cardW - P
  const contentW = cardW - P * 2

  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')

  const setFont = (ctx, weight, size) => {
    ctx.font = `${weight} ${size}px ${fontFamily}`
  }

  const wrapText = (text, maxWidth, weight, size) => {
    const raw = String(text ?? '')
    if (!raw) return ['']
    setFont(mctx, weight, size)
    const out = []
    const paragraphs = raw.split(/\r?\n/)
    for (let pi = 0; pi < paragraphs.length; pi++) {
      const words = paragraphs[pi].split(/\s+/).filter(Boolean)
      if (!words.length) {
        out.push('')
        continue
      }
      let line = ''
      for (let wi = 0; wi < words.length; wi++) {
        const word = words[wi]
        const test = line ? `${line} ${word}` : word
        if (mctx.measureText(test).width <= maxWidth) {
          line = test
        } else {
          if (line) out.push(line)
          if (mctx.measureText(word).width <= maxWidth) {
            line = word
          } else {
            let chunk = ''
            for (let ci = 0; ci < word.length; ci++) {
              const chTest = chunk + word[ci]
              if (chunk && mctx.measureText(chTest).width > maxWidth) {
                out.push(chunk)
                chunk = word[ci]
              } else {
                chunk = chTest
              }
            }
            line = chunk
          }
        }
      }
      if (line) out.push(line)
    }
    return out.length ? out : ['']
  }

  const roundRectPath = (ctx, x, y, w, h, r) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + r)
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
  }

  const ops = []
  let y = cardY + P

  const pushDivider = () => {
    y += 10
    const dy = y
    ops.push((ctx) => {
      ctx.save()
      ctx.strokeStyle = '#C7D2E3'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(x0, dy)
      ctx.lineTo(x1, dy)
      ctx.stroke()
      ctx.restore()
    })
    y += 10
  }

  const pushKvRow = (label, value, rowOpts = {}) => {
    const lSize = rowOpts.labelSize || 13
    const vSize = rowOpts.valueSize || 13
    const lWeight = rowOpts.labelWeight || 400
    const vWeight = rowOpts.valueWeight || 400
    const lColor = rowOpts.labelColor || '#0F1B33'
    const vColor = rowOpts.valueColor || '#0F1B33'
    const lineH = rowOpts.lineH || Math.round(Math.max(lSize, vSize) * 1.42)
    const padTop = rowOpts.padTop || 2
    const padBot = rowOpts.padBot || 3

    setFont(mctx, lWeight, lSize)
    const labelW = mctx.measureText(String(label)).width
    const maxValW = Math.max(120, contentW - Math.min(labelW, contentW * 0.55) - 12)
    const vLines = wrapText(value, maxValW, vWeight, vSize)

    y += padTop
    const sy = y
    ops.push((ctx) => {
      ctx.textBaseline = 'top'
      setFont(ctx, lWeight, lSize)
      ctx.fillStyle = lColor
      ctx.textAlign = 'left'
      ctx.fillText(String(label), x0, sy)

      setFont(ctx, vWeight, vSize)
      ctx.fillStyle = vColor
      ctx.textAlign = 'right'
      for (let i = 0; i < vLines.length; i++) {
        ctx.fillText(vLines[i], x1, sy + i * lineH)
      }
    })
    y += Math.max(1, vLines.length) * lineH + padBot
  }

  let stampText = ''
  let stampColor = '#0369A1'
  let stampBg = '#E0F2FE'
  let stampBoxW = 0
  if (mode === 'passbook') {
    if (ledger.remainingDue === 0) {
      stampText = s.stampPaid
      stampColor = '#15803D'
      stampBg = '#DCFCE7'
    } else if (ledger.overdueAmount > 0) {
      stampText = s.stampOverdue
      stampColor = '#B91C1C'
      stampBg = '#FEE2E2'
    } else {
      stampText = s.stampActive
      stampColor = '#0369A1'
      stampBg = '#E0F2FE'
    }
    setFont(mctx, 700, 10.5)
    stampBoxW = Math.ceil(mctx.measureText(stampText).width) + 18
  }

  const headerTextMaxW = stampBoxW ? contentW - stampBoxW - 10 : contentW
  const shopLines = wrapText(shopName, headerTextMaxW, 700, 17)
  const subtitleText = mode === 'payment' ? s.receiptSubtitle : mode === 'passbook' ? s.passbookSubtitle : s.statementSubtitle
  const subLines = wrapText(subtitleText, headerTextMaxW, 400, 12)
  const headerStartY = y

  if (stampText) {
    ops.push((ctx) => {
      const sx = x1 - stampBoxW
      const sy = headerStartY + 2
      const sh = 22
      ctx.save()
      roundRectPath(ctx, sx, sy, stampBoxW, sh, 6)
      ctx.fillStyle = stampBg
      ctx.fill()
      ctx.strokeStyle = stampColor
      ctx.lineWidth = 1.5
      ctx.stroke()
      setFont(ctx, 700, 10.5)
      ctx.fillStyle = stampColor
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(stampText, sx + stampBoxW / 2, sy + sh / 2 + 0.5)
      ctx.restore()
    })
  }

  const hy = y
  ops.push((ctx) => {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    let cy = hy
    setFont(ctx, 700, 17)
    ctx.fillStyle = '#0F1B33'
    for (let i = 0; i < shopLines.length; i++) {
      ctx.fillText(shopLines[i], x0, cy)
      cy += 22
    }
    setFont(ctx, 400, 12)
    ctx.fillStyle = '#52607A'
    for (let j = 0; j < subLines.length; j++) {
      ctx.fillText(subLines[j], x0, cy)
      cy += 17
    }
    setFont(ctx, 400, 11.5)
    ctx.fillStyle = '#52607A'
    ctx.fillText(`${s.date}: ${formatShortDate(refDate)}`, x0, cy + 1)
  })
  y += shopLines.length * 22 + subLines.length * 17 + 18

  pushDivider()

  pushKvRow(s.customer, customer.name, { valueWeight: 700 })
  if (customer.phone) {
    const fmtCanvasPhone = normalizeBdPhone(customer.phone)
    pushKvRow(s.phone, fmtCanvasPhone ? fmtCanvasPhone.display : customer.phone)
  }
  pushKvRow(s.item, customer.product)
  if (mode === 'passbook') {
    pushKvRow(s.saleDate, `${formatShortDate(customer.saleDate)} · ${customer.months} ${s.monthsUnit}`, {
      labelSize: 12,
      valueSize: 12,
      labelColor: '#52607A',
      valueColor: '#52607A'
    })
    if (Number(customer.marketPrice) > 0) {
      pushKvRow(s.marketPrice, `৳ ${formatTaka(customer.marketPrice)}`, {
        labelSize: 12,
        valueSize: 12,
        labelColor: '#52607A',
        valueColor: '#52607A'
      })
    }
    const totalEmiPrice = getCustomerTotalEmiPrice(customer)
    if (totalEmiPrice > 0) {
      pushKvRow(s.totalEmiPrice, `৳ ${formatTaka(totalEmiPrice)}`, {
        labelSize: 12,
        valueSize: 12,
        labelWeight: 600,
        valueWeight: 600,
        labelColor: '#0F1B33',
        valueColor: '#0F1B33'
      })
    }
    if (Number(customer.downPayment) > 0) {
      pushKvRow(s.downPayment, `৳ ${formatTaka(customer.downPayment)}`, {
        labelSize: 12,
        valueSize: 12,
        labelColor: '#52607A',
        valueColor: '#52607A'
      })
    }
  }

  pushDivider()

  if (mode === 'payment' && payment) {
    pushKvRow(s.paidAmount, `৳ ${formatTaka(payment.amount)}`, { valueWeight: 700 })
    pushKvRow(s.paymentDate, formatShortDate(payment.paymentDate))
    if (payment.note) pushKvRow(s.note, payment.note)
    pushDivider()
  }

  pushKvRow(s.totalDue, `৳ ${formatTaka(customer.totalDue)}`)
  pushKvRow(s.totalPaid, `৳ ${formatTaka(ledger.totalPaid)}`)
  if (mode === 'passbook' && ledger.dueTillToday > 0) {
    pushKvRow(s.currentDue, `৳ ${formatTaka(ledger.dueTillToday)}`, {
      labelWeight: 600,
      valueWeight: 600,
      labelColor: '#B91C1C',
      valueColor: '#B91C1C'
    })
  }
  pushKvRow(s.remainingDue, `৳ ${formatTaka(ledger.remainingDue)}`, {
    labelSize: 15,
    valueSize: 15,
    labelWeight: 700,
    valueWeight: 700,
    padTop: 5,
    padBot: 4
  })
  if (ledger.nextDue) {
    pushKvRow(
      s.nextDue,
      `৳ ${formatTaka(ledger.nextDue.due)} (${formatShortDate(ledger.nextDue.dueDate)})`,
      { labelSize: 12, valueSize: 12, labelColor: '#52607A', valueColor: '#52607A' }
    )
  }

  if (mode === 'passbook' && Array.isArray(ledger.schedule) && ledger.schedule.length) {
    pushDivider()
    const schedTitleY = y
    ops.push((ctx) => {
      setFont(ctx, 700, 12)
      ctx.fillStyle = '#0F1B33'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(s.emiSchedule, x0, schedTitleY)
    })
    y += 20

    const colNoX = x0 + 4
    const colDateX = x0 + 28
    const colEmiX = x0 + 204
    const colPaidX = x0 + 292
    const colStatX = x1 - 4

    const hdrY = y
    const hdrH = 22
    ops.push((ctx) => {
      ctx.fillStyle = '#F1F5F9'
      ctx.fillRect(x0, hdrY, contentW, hdrH)
      ctx.strokeStyle = '#CBD5E1'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x0, hdrY + hdrH)
      ctx.lineTo(x1, hdrY + hdrH)
      ctx.stroke()

      setFont(ctx, 600, 10.5)
      ctx.fillStyle = '#52607A'
      ctx.textBaseline = 'middle'
      const mid = hdrY + hdrH / 2 + 0.5
      ctx.textAlign = 'left'
      ctx.fillText(s.colNo, colNoX, mid)
      ctx.fillText(s.colDueDate, colDateX, mid)
      ctx.textAlign = 'right'
      ctx.fillText(s.colEmi, colEmiX, mid)
      ctx.fillText(s.colPaid, colPaidX, mid)
      ctx.fillText(s.colStatus, colStatX, mid)
    })
    y += hdrH

    for (let si = 0; si < ledger.schedule.length; si++) {
      const row = ledger.schedule[si]
      const idx = si
      const ry = y
      const rh = 24
      const stText =
        row.state === 'paid'
          ? s.paid
          : row.isOverdue
            ? s.overdue
            : row.state === 'partial'
              ? s.partial
              : row.isDueToday
                ? s.dueToday
                : s.upcoming
      const stColor =
        row.state === 'paid'
          ? '#15803D'
          : row.isOverdue
            ? '#B91C1C'
            : row.state === 'partial' || row.isDueToday
              ? '#B45309'
              : '#52607A'

      ops.push((ctx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = '#F8FAFC'
          ctx.fillRect(x0, ry, contentW, rh)
        }
        ctx.strokeStyle = '#E2E8F0'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x0, ry + rh)
        ctx.lineTo(x1, ry + rh)
        ctx.stroke()

        setFont(ctx, 400, 11.5)
        ctx.fillStyle = '#0F1B33'
        ctx.textBaseline = 'middle'
        const mid = ry + rh / 2 + 0.5
        ctx.textAlign = 'left'
        ctx.fillText(String(row.index), colNoX, mid)
        ctx.fillText(formatShortDate(row.dueDate), colDateX, mid)
        ctx.textAlign = 'right'
        ctx.fillText(`৳${formatTaka(row.expected)}`, colEmiX, mid)
        ctx.fillText(`৳${formatTaka(row.paid || 0)}`, colPaidX, mid)
        setFont(ctx, 600, 11)
        ctx.fillStyle = stColor
        ctx.fillText(stText, colStatX, mid)
      })
      y += rh
    }
  }

  if (mode !== 'payment') {
    const payList = Array.isArray(ledger.paymentsDesc) ? ledger.paymentsDesc : []
    if (payList.length) {
      pushDivider()
      const phTitleY = y
      const phTitle = mode === 'passbook' ? s.paymentHistory : s.recentPayments
      ops.push((ctx) => {
        setFont(ctx, 700, 12)
        ctx.fillStyle = '#0F1B33'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.fillText(phTitle, x0, phTitleY)
      })
      y += 20

      const displayPayments = mode === 'passbook' ? payList : payList.slice(0, 5)
      for (let pi = 0; pi < displayPayments.length; pi++) {
        const p = displayPayments[pi]
        pushKvRow(formatShortDate(p.paymentDate), `৳ ${formatTaka(p.amount)}`, {
          labelSize: 12,
          valueSize: 12,
          padTop: 2,
          padBot: p.note ? 1 : 3
        })
        if (p.note) {
          const noteLines = wrapText(p.note, contentW, 400, 10.5)
          const ny = y
          ops.push((ctx) => {
            setFont(ctx, 400, 10.5)
            ctx.fillStyle = '#52607A'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'top'
            for (let ni = 0; ni < noteLines.length; ni++) {
              ctx.fillText(noteLines[ni], x0, ny + ni * 14)
            }
          })
          y += noteLines.length * 14 + 3
        }
      }
    } else if (mode === 'passbook') {
      pushDivider()
      const npY = y
      ops.push((ctx) => {
        setFont(ctx, 400, 12)
        ctx.fillStyle = '#52607A'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.fillText(s.noPayments, x0, npY)
      })
      y += 18
    }
  }

  pushDivider()

  if (mode === 'passbook') {
    y += 26
    const fy = y
    ops.push((ctx) => {
      ctx.save()
      ctx.strokeStyle = '#94A3B8'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x0, fy)
      ctx.lineTo(x0 + 148, fy)
      ctx.stroke()

      setFont(ctx, 400, 11.5)
      ctx.fillStyle = '#52607A'
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      ctx.fillText(s.signature, x0, fy + 5)
      ctx.textAlign = 'right'
      ctx.fillText(s.thankYou, x1, fy + 5)
      ctx.restore()
    })
    y += 22
  } else {
    const ty = y + 2
    ops.push((ctx) => {
      setFont(ctx, 400, 12)
      ctx.fillStyle = '#52607A'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText(s.thankYou, W / 2, ty)
    })
    y += 20
  }

  const cardH = y + P - cardY
  const totalH = cardY + cardH + M

  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = totalH * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, totalH)

  ctx.save()
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 10)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#96A6C4'
  ctx.lineWidth = 1.2
  ctx.setLineDash([5, 4])
  ctx.stroke()
  ctx.restore()

  for (let oi = 0; oi < ops.length; oi++) {
    ops[oi](ctx)
  }

  return canvas
}

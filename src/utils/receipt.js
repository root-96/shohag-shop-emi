import { DEFAULT_SHOP_NAME } from './constants.js'
import { formatShortDate, todayIso } from './date.js'
import { formatTaka, getCustomerTotalEmiPrice, normalizeBdPhone } from './format.js'

export function getReceiptStrings(lang) {
  if (lang === 'bn') {
    return {
      lang: 'bn',
      receiptTitle: 'পেমেন্ট রসিদ',
      statementTitle: 'কাস্টমার বকেয়া বিবরণী',
      passbookTitle: 'কিস্তি পাসবুক',
      receiptSubtitle: 'কিস্তি জমার রসিদ',
      statementSubtitle: 'কাস্টমার বাকি ও পরিশোধ বিবরণী',
      passbookSubtitle: 'কিস্তি পাসবুক ও সময়সূচী',
      reminderHeader: 'কিস্তি তাগাদা',
      greeting: 'আসসালামু আলাইকুম',
      overdueLine: 'বকেয়া কিস্তি',
      daysUnit: 'দিন',
      upcomingLine: 'আসন্ন কিস্তি',
      dueWord: 'তারিখ',
      reminderFooter: 'অনুগ্রহ করে দ্রুত পরিশোধ করুন। ধন্যবাদ!',
      date: 'তারিখ',
      customer: 'ক্রেতা',
      phone: 'মোবাইল',
      item: 'পণ্য',
      paidAmount: 'জমার পরিমাণ',
      paymentDate: 'জমার তারিখ',
      note: 'নোট',
      saleDate: 'বিক্রির তারিখ',
      plan: 'মেয়াদ',
      monthsUnit: 'মাস',
      marketPrice: 'নগদ মূল্য',
      totalEmiPrice: 'মোট মূল্য (কিস্তিসহ)',
      downPayment: 'ডাউন পেমেন্ট',
      totalDue: 'মোট কিস্তি',
      totalPaid: 'মোট জমা',
      currentDue: 'আজ পর্যন্ত বকেয়া',
      remainingDue: 'মোট অবশিষ্ট বাকি',
      nextDue: 'পরবর্তী কিস্তি',
      onWord: 'তারিখ',
      emiSchedule: 'কিস্তির সময়সূচী',
      colNo: '#',
      colDueDate: 'তারিখ',
      colEmi: 'কিস্তি',
      colPaid: 'জমা',
      colStatus: 'অবস্থা',
      recentPayments: 'সাম্প্রতিক জমা',
      paymentHistory: 'জমার ইতিহাস',
      noPayments: 'এখনও কোনো টাকা জমা হয়নি।',
      paid: 'পরিশোধিত',
      partial: 'আংশিক',
      overdue: 'বকেয়া',
      dueToday: 'আজকে বাকি',
      upcoming: 'আসন্ন',
      stampPaid: 'সম্পূর্ণ পরিশোধিত',
      stampOverdue: 'বকেয়া আছে',
      stampActive: 'চলমান',
      signature: 'দোকানের স্বাক্ষর ও সিল',
      thankYou: 'ধন্যবাদ!'
    }
  }
  return {
    lang: 'en',
    receiptTitle: 'Payment receipt',
    statementTitle: 'Customer ledger receipt',
    passbookTitle: 'EMI Passbook',
    receiptSubtitle: 'Installment Payment Receipt',
    statementSubtitle: 'Customer Due Statement',
    passbookSubtitle: 'Installment Passbook & Schedule',
    reminderHeader: 'Installment Reminder',
    greeting: 'Assalamu Alaikum',
    overdueLine: 'Overdue amount',
    daysUnit: 'days',
    upcomingLine: 'Upcoming EMI',
    dueWord: 'Due',
    reminderFooter: 'Please pay at your earliest convenience. Thank you!',
    date: 'Date',
    customer: 'Customer',
    phone: 'Phone',
    item: 'Item',
    paidAmount: 'Paid amount',
    paymentDate: 'Payment date',
    note: 'Note',
    saleDate: 'Sale date',
    plan: 'Plan',
    monthsUnit: 'months',
    marketPrice: 'Market price',
    totalEmiPrice: 'Total price (with EMI)',
    downPayment: 'Down payment',
    totalDue: 'Total due',
    totalPaid: 'Total paid',
    currentDue: 'Current due (till today)',
    remainingDue: 'Remaining due',
    nextDue: 'Next due',
    onWord: 'on',
    emiSchedule: 'EMI Schedule',
    colNo: '#',
    colDueDate: 'Due Date',
    colEmi: 'EMI',
    colPaid: 'Paid',
    colStatus: 'Status',
    recentPayments: 'Recent payments',
    paymentHistory: 'Payment history',
    noPayments: 'No payments recorded yet.',
    paid: 'Paid',
    partial: 'Partial',
    overdue: 'Overdue',
    dueToday: 'Due today',
    upcoming: 'Upcoming',
    stampPaid: 'PAID OFF',
    stampOverdue: 'OVERDUE',
    stampActive: 'ACTIVE',
    signature: 'Authorized signature',
    thankYou: 'Thank you!'
  }
}

export function buildReceiptFilename(shopName, mode, customerName, dateIso) {
  const slug = (val, fallback) => {
    const s = String(val || '')
      .trim()
      .replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '-')
      .replace(/^-+|-+$/g, '')
    if (!s) return fallback
    return s.slice(0, 32).replace(/-+$/g, '') || fallback
  }
  const modeLabel = mode === 'passbook' ? 'passbook' : mode === 'payment' ? 'receipt' : 'statement'
  const datePart = formatShortDate(dateIso || todayIso()).replace(/\//g, '-')
  return `${slug(shopName, 'shop')}_${modeLabel}_${slug(customerName, 'customer')}_${datePart}.jpg`
}

export function formatReceiptText(opts) {
  const shopName = (opts.shopName || DEFAULT_SHOP_NAME).trim()
  const { customer, ledger, payment } = opts
  const mode = opts.mode || 'ledger'
  const refDate = opts.today || todayIso()
  const s = getReceiptStrings(opts.lang)
  const lines = []

  if (mode === 'reminder') {
    lines.push(`*${shopName}* — ${s.reminderHeader}`)
    lines.push(`${s.greeting} ${customer.name},`)
    lines.push(`${s.item}: ${customer.product}`)
    if (ledger.overdueAmount > 0) {
      lines.push(`${s.overdueLine}: ৳ ${formatTaka(ledger.overdueAmount)} (${ledger.overdueDays} ${s.daysUnit})`)
    } else if (ledger.nextDue) {
      lines.push(`${s.upcomingLine}: ৳ ${formatTaka(ledger.nextDue.due)} (${s.dueWord}: ${formatShortDate(ledger.nextDue.dueDate)})`)
    }
    lines.push(`${s.remainingDue}: ৳ ${formatTaka(ledger.remainingDue)}`)
    lines.push(s.reminderFooter)
    return lines.join('\n')
  }

  lines.push(`*${shopName}*`)
  lines.push(mode === 'payment' ? s.receiptSubtitle : mode === 'passbook' ? s.passbookSubtitle : s.statementSubtitle)
  lines.push(`${s.date}: ${formatShortDate(refDate)}`)
  if (mode === 'passbook') {
    const stampLabel = ledger.remainingDue === 0 ? s.stampPaid : ledger.overdueAmount > 0 ? s.stampOverdue : s.stampActive
    lines.push(`${s.colStatus}: ${stampLabel}`)
  }
  lines.push('------------------------')
  lines.push(`${s.customer}: ${customer.name}`)
  if (customer.phone) {
    const fmtPhone = normalizeBdPhone(customer.phone)
    lines.push(`${s.phone}: ${fmtPhone ? fmtPhone.display : customer.phone}`)
  }
  lines.push(`${s.item}: ${customer.product}`)
  if (mode === 'passbook') {
    lines.push(`${s.saleDate}: ${formatShortDate(customer.saleDate)} (${customer.months} ${s.monthsUnit})`)
    if (Number(customer.marketPrice) > 0) lines.push(`${s.marketPrice}: ৳ ${formatTaka(customer.marketPrice)}`)
    const totalEmiPrice = getCustomerTotalEmiPrice(customer)
    if (totalEmiPrice > 0) lines.push(`${s.totalEmiPrice}: ৳ ${formatTaka(totalEmiPrice)}`)
    if (Number(customer.downPayment) > 0) lines.push(`${s.downPayment}: ৳ ${formatTaka(customer.downPayment)}`)
  }
  lines.push('------------------------')

  if (mode === 'payment' && payment) {
    lines.push(`${s.paidAmount}: ৳ ${formatTaka(payment.amount)}`)
    lines.push(`${s.paymentDate}: ${formatShortDate(payment.paymentDate)}`)
    if (payment.note) lines.push(`${s.note}: ${payment.note}`)
    lines.push('------------------------')
  }

  lines.push(`${s.totalDue}: ৳ ${formatTaka(customer.totalDue)}`)
  lines.push(`${s.totalPaid}: ৳ ${formatTaka(ledger.totalPaid)}`)
  if (mode === 'passbook' && ledger.dueTillToday > 0) {
    lines.push(`${s.currentDue}: ৳ ${formatTaka(ledger.dueTillToday)}`)
  }
  lines.push(`${s.remainingDue}: ৳ ${formatTaka(ledger.remainingDue)}`)
  if (ledger.nextDue) {
    lines.push(`${s.nextDue}: ৳ ${formatTaka(ledger.nextDue.due)} (${formatShortDate(ledger.nextDue.dueDate)})`)
  }

  if (mode === 'passbook' && Array.isArray(ledger.schedule) && ledger.schedule.length) {
    lines.push('------------------------')
    lines.push(`${s.emiSchedule}:`)
    for (let i = 0; i < ledger.schedule.length; i++) {
      const row = ledger.schedule[i]
      const mark = row.state === 'paid' ? '✓' : row.state === 'partial' ? '◐' : '○'
      const stLabel =
        row.state === 'paid'
          ? s.paid
          : row.state === 'partial'
            ? s.partial
            : row.isOverdue
              ? s.overdue
              : row.isDueToday
                ? s.dueToday
                : s.upcoming
      lines.push(
        `${mark} ${row.index}. ${formatShortDate(row.dueDate)} · ${s.colEmi} ৳ ${formatTaka(row.expected)} · ${s.colPaid} ৳ ${formatTaka(row.paid || 0)} (${stLabel})`
      )
    }
  }

  if (mode !== 'payment') {
    const payList = Array.isArray(ledger.paymentsDesc) ? ledger.paymentsDesc : []
    if (mode === 'passbook') {
      lines.push('------------------------')
      lines.push(`${s.paymentHistory}:`)
      if (payList.length) {
        for (let j = 0; j < payList.length; j++) {
          const p = payList[j]
          let pLine = `${formatShortDate(p.paymentDate)}: ৳ ${formatTaka(p.amount)}`
          if (p.note) pLine += ` — ${p.note}`
          lines.push(pLine)
        }
      } else {
        lines.push(s.noPayments)
      }
    } else if (payList.length) {
      lines.push('------------------------')
      lines.push(`${s.recentPayments}:`)
      const recentLimit = Math.min(5, payList.length)
      for (let k = 0; k < recentLimit; k++) {
        const rp = payList[k]
        let rpLine = `${formatShortDate(rp.paymentDate)}: ৳ ${formatTaka(rp.amount)}`
        if (rp.note) rpLine += ` — ${rp.note}`
        lines.push(rpLine)
      }
    }
  }

  lines.push('------------------------')
  lines.push(s.thankYou)
  return lines.join('\n')
}

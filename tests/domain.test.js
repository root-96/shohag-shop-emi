import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { addDaysIso, addMonthsIso, daysBetweenIso, formatShortDate, parseIsoDate } from '../src/utils/date.js'
import {
  formatCompactTaka,
  getCustomerTotalEmiPrice,
  isZeroValue,
  normalizeBdPhone
} from '../src/utils/format.js'
import { decodeEmiCode, encodeEmiCode } from '../src/utils/emiCode.js'
import {
  buildInstallmentSchedule,
  computeCustomerLedger,
  computeDashboardMetrics,
  matchesCustomerFilter
} from '../src/utils/ledger.js'
import { buildReceiptFilename, formatReceiptText } from '../src/utils/receipt.js'
import { createDemoDataset } from '../src/utils/demo.js'

const cust = {
  id: 'c1',
  name: 'Karim Mia',
  phone: '01712-345678',
  product: 'Walton Fridge',
  totalDue: 47600,
  months: 6,
  typicalEmi: 8278,
  lastEmi: 6210,
  lmonthPct: 75,
  saleDate: '2026-10-15',
  firstDueDate: '2026-11-15'
}

const p1 = { id: 'p1', customerId: 'c1', amount: 3000, paymentDate: '2026-11-15', method: 'Cash', createdAt: '2026-11-15T10:00:00Z' }
const p2 = { id: 'p2', customerId: 'c1', amount: 10000, paymentDate: '2026-12-15', method: 'bKash', createdAt: '2026-12-15T11:00:00Z' }
const p3 = { id: 'p3', customerId: 'c1', amount: 34600, paymentDate: '2026-12-15', method: 'Cash', createdAt: '2026-12-15T12:00:00Z' }

describe('Date utilities (dd/mm/yyyy & ISO math)', () => {
  it('handles month clamping and leap years', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsIso('2028-01-31', 1)).toBe('2028-02-29')
    expect(addDaysIso('2026-12-15', 3)).toBe('2026-12-18')
    expect(daysBetweenIso('2026-12-10', '2026-12-15')).toBe(5)
  })

  it('formats UI dates as dd/mm/yyyy', () => {
    expect(formatShortDate('2026-12-05')).toBe('05/12/2026')
    expect(formatShortDate('2026-01-09')).toBe('09/01/2026')
    expect(formatShortDate('2026-12-17T10:00:00.000Z')).toBe('17/12/2026')
    expect(formatShortDate('')).toBe('')
  })

  it('rejects invalid calendar dates in parseIsoDate', () => {
    expect(parseIsoDate('2026-02-28')).toEqual({ year: 2026, month: 2, day: 28 })
    expect(parseIsoDate('2026-02-29')).toBeNull()
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 })
    expect(parseIsoDate('2026-02-31')).toBeNull()
    expect(parseIsoDate('2026-04-31')).toBeNull()
  })
})

describe('Schedule & FIFO waterfall ledger math', () => {
  it('builds balanced default schedule', () => {
    const sched = buildInstallmentSchedule({ totalDue: 47600, months: 6, firstDueDate: '2026-12-15', lmonthPct: 75 })
    expect(sched).toHaveLength(6)
    expect(sched[0].expected).toBe(8278)
    expect(sched[5].expected).toBe(6210)
    expect(sched.reduce((s, r) => s + r.expected, 0)).toBe(47600)
  })

  it('tracks partial, extra, and full settlement payments', () => {
    const l1 = computeCustomerLedger(cust, [p1], '2026-12-15')
    expect(l1.schedule[0].state).toBe('partial')
    expect(l1.schedule[0].paid).toBe(3000)
    expect(l1.schedule[0].due).toBe(5278)
    expect(l1.remainingDue).toBe(44600)
    expect(l1.statusCategory).toBe('overdue')
    expect(l1.overdueDays).toBe(30)
    expect(l1.dueTodayAmount).toBe(8278)
    expect(l1.dueTillToday).toBe(13556)

    const l2 = computeCustomerLedger(cust, [p1, p2], '2026-12-15')
    expect(l2.schedule[0].state).toBe('paid')
    expect(l2.schedule[1].state).toBe('partial')
    expect(l2.schedule[1].paid).toBe(4722)
    expect(l2.remainingDue).toBe(34600)
    expect(l2.statusCategory).toBe('due_soon')

    const l3 = computeCustomerLedger(cust, [p1, p2, p3], '2026-12-15')
    expect(l3.remainingDue).toBe(0)
    expect(l3.statusCategory).toBe('paid')
    expect(l3.schedule.every((r) => r.state === 'paid')).toBe(true)
  })

  it('matches missing_buying customer filter regardless of paid status', () => {
    const paidNoCost = computeCustomerLedger({ ...cust, buyingPrice: '' }, [p1, p2, p3], '2026-12-15')
    const activeWithCost = computeCustomerLedger({ ...cust, buyingPrice: 40000 }, [], '2026-12-15')
    expect(matchesCustomerFilter(paidNoCost, 'missing_buying', '2026-12-15')).toBe(true)
    expect(matchesCustomerFilter(activeWithCost, 'missing_buying', '2026-12-15')).toBe(false)
  })

  it('computes demo dashboard metrics accurately', () => {
    const demo = createDemoDataset('2026-12-15')
    expect(demo.customers).toHaveLength(5)
    expect(demo.payments).toHaveLength(4)
    const ledgers = demo.customers.map((c) => computeCustomerLedger(c, demo.payments, '2026-12-15'))
    const m = computeDashboardMetrics(ledgers, demo.payments, '2026-12-15')
    expect(m.overdueCount).toBe(2)
    expect(m.dueSoonCount).toBe(2)
    expect(m.paidCount).toBe(1)
    expect(m.activeCount).toBe(4)
    expect(m.collectedToday).toBeGreaterThan(0)
  })
})

describe('EMI Calculator transfer code', () => {
  it('round-trips EMI1 base64 code cleanly', () => {
    const encoded = encodeEmiCode({
      v: 1,
      mp: 50000,
      dp: 10000,
      rem: 40000,
      rate: 19,
      chg: 7600,
      tp: 57600,
      due: 47600,
      m: 6,
      lp: 75,
      typ: 8278,
      lst: 6210,
      sch: [8278, 8278, 8278, 8278, 8278, 6210]
    })
    const decoded = decodeEmiCode(encoded)
    expect(decoded.totalDue).toBe(47600)
    expect(decoded.marketPrice).toBe(50000)
    expect(decoded.downPayment).toBe(10000)
    expect(decoded.scheduleAmounts).toHaveLength(6)
    expect(decodeEmiCode('invalid')).toBeNull()
  })
})

describe('BD Phone normalization & WhatsApp links', () => {
  const expectedBd = { wa: '8801712345678', tel: '+8801712345678', display: '01712345678' }
  it.each([
    '8801712345678',
    '+880 1712-345678',
    '008801712345678',
    '01712345678',
    '01712-345678',
    '+01712345678',
    '1712345678',
    '88001712345678',
    '881712345678',
    '০১৭১২৩৪৫৬৭৮'
  ])('normalizes %s to 8801712345678', (raw) => {
    expect(normalizeBdPhone(raw)).toEqual(expectedBd)
  })

  it('preserves international numbers and rejects invalid values', () => {
    expect(normalizeBdPhone('+447911123456')).toEqual({
      wa: '447911123456',
      tel: '+447911123456',
      display: '+447911123456'
    })
    expect(normalizeBdPhone('')).toBeNull()
    expect(normalizeBdPhone('12345')).toBeNull()
  })
})

describe('Passbook text, total EMI price, filename & privacy invariants', () => {
  it('includes full passbook without payment methods or internal buyingPrice', () => {
    const pbCust = { ...cust, marketPrice: 55000, downPayment: 10000, buyingPrice: 42000 }
    const pbLedger = computeCustomerLedger(pbCust, [p1, p2], '2026-12-15')
    expect(getCustomerTotalEmiPrice(pbCust)).toBe(57600)

    const rcpt = formatReceiptText({ shopName: 'Shohag Shop', customer: pbCust, ledger: pbLedger, payment: p2, mode: 'payment', today: '2026-12-15' })
    const pbEn = formatReceiptText({ shopName: 'Shohag Shop', customer: pbCust, ledger: pbLedger, mode: 'passbook', lang: 'en', today: '2026-12-15' })
    const pbBn = formatReceiptText({ shopName: 'সোহাগ শপ', customer: pbCust, ledger: pbLedger, mode: 'passbook', lang: 'bn', today: '2026-12-15' })

    expect(pbEn).toContain('Date: 15/12/2026')
    expect(pbEn).toContain('Status: ACTIVE')
    expect(pbEn).toContain('Market price: ৳ 55,000')
    expect(pbEn).toContain('Total price (with EMI): ৳ 57,600')
    expect(pbEn).toContain('Down payment: ৳ 10,000')
    expect(pbEn).toContain('EMI ৳ 8,278 · Paid ৳ 8,278 (Paid)')
    expect(pbEn).toContain('15/11/2026: ৳ 3,000')
    expect(pbEn).toContain('15/12/2026: ৳ 10,000')

    expect(pbBn).toContain('তারিখ: 15/12/2026')
    expect(pbBn).toContain('মোট মূল্য (কিস্তিসহ): ৳ 57,600')
    expect(pbBn).toContain('জমার ইতিহাস:')

    const combined = `${rcpt}\n${pbEn}\n${pbBn}`
    expect(combined).not.toMatch(/\b(Cash|bKash|Nagad|Bank)\b|Method:/i)
    expect(combined).not.toMatch(/42,000|buying/i)

    const pbEmpty = formatReceiptText({
      shopName: 'Shohag Shop',
      customer: pbCust,
      ledger: computeCustomerLedger(pbCust, [], '2026-12-15'),
      mode: 'passbook',
      lang: 'en',
      today: '2026-12-15'
    })
    expect(pbEmpty).toContain('No payments recorded yet.')
  })

  it('builds safe filenames for EN and BN', () => {
    expect(buildReceiptFilename('Shohag Shop', 'passbook', 'Karim Mia', '2026-12-15')).toBe(
      'Shohag-Shop_passbook_Karim-Mia_15-12-2026.jpg'
    )
    expect(buildReceiptFilename('বিসমিল্লাহ টেলিকম', 'passbook', 'Karim Mia', '2026-12-15')).toBe(
      'বিসমিল্লাহ-টেলিকম_passbook_Karim-Mia_15-12-2026.jpg'
    )
    expect(buildReceiptFilename('সোহাগ শপ', 'payment', 'রফিক', '2026-12-05')).toBe(
      'সোহাগ-শপ_receipt_রফিক_05-12-2026.jpg'
    )
  })

  it('formats compact taka numbers', () => {
    expect(formatCompactTaka(0)).toBe('0')
    expect(formatCompactTaka(850)).toBe('850')
    expect(formatCompactTaka(1500)).toBe('1.5k')
    expect(formatCompactTaka(12500)).toBe('13k')
    expect(formatCompactTaka(123435)).toBe('1.2L')
    expect(formatCompactTaka(1250000)).toBe('13L')
  })

  it('detects numeric zero values without flagging empty strings or non-zero numbers', () => {
    expect(isZeroValue(0)).toBe(true)
    expect(isZeroValue('0')).toBe(true)
    expect(isZeroValue('0.00')).toBe(true)
    expect(isZeroValue('৳ 0')).toBe(true)
    expect(isZeroValue('')).toBe(false)
    expect(isZeroValue('   ')).toBe(false)
    expect(isZeroValue(null)).toBe(false)
    expect(isZeroValue(undefined)).toBe(false)
    expect(isZeroValue(100)).toBe(false)
    expect(isZeroValue('12.5')).toBe(false)
    expect(isZeroValue('abc')).toBe(false)
  })
})

describe('UI privacy & security hygiene across Vue SFCs', () => {
  const walkVue = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return walkVue(full)
      return entry.name.endsWith('.vue') ? [full] : []
    })

  it('never leaks Master PIN hints or payment method UI labels in SFC templates', () => {
    const vueFiles = walkVue(path.resolve('src'))
    expect(vueFiles.length).toBeGreaterThanOrEqual(15)
    for (const file of vueFiles) {
      const content = fs.readFileSync(file, 'utf8')
      expect(content, file).not.toMatch(/master\s*pin|two-tier|daily\s*pin|1[- ]month/i)
      expect(content, file).not.toMatch(/\b(bKash|Nagad|All methods|Payment method|collectedCash|collectedDigital)\b/i)
      expect(content, file).not.toMatch(/2580|2345/)
    }
  })

  it('preserves hidden admin PIN auth logic inside store', () => {
    const compDir = path.resolve('src/composables')
    const authCode = fs.readFileSync(path.join(compDir, 'useAuthSync.js'), 'utf8')
    expect(authCode).toContain("auth.pinType === 'master'")
    for (const file of fs.readdirSync(compDir).filter((f) => f.endsWith('.js'))) {
      const code = fs.readFileSync(path.join(compDir, file), 'utf8')
      expect(code, file).not.toMatch(/Master PIN|Daily PIN|1 month|Daily App PIN/i)
    }
  })
})

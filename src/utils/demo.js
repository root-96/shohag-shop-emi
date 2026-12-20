import { addDaysIso, addMonthsIso, todayIso } from './date.js'
import { buildInstallmentSchedule } from './ledger.js'

export function createDemoDataset(refToday) {
  const t = refToday || todayIso()
  const nowIso = `${t}T10:00:00.000Z`

  const makeDemoCustomer = (
    id,
    name,
    phone,
    product,
    address,
    notes,
    totalDue,
    months,
    lmonthPct,
    saleDate,
    firstDueDate,
    marketPrice,
    downPayment,
    interestRate,
    buyingPrice = ''
  ) => {
    const sched = buildInstallmentSchedule({ totalDue, months, firstDueDate, lmonthPct })
    return {
      id,
      name,
      phone,
      product,
      address,
      notes,
      buyingPrice,
      marketPrice,
      downPayment,
      interestRate,
      totalDue,
      months,
      typicalEmi: sched[0] ? sched[0].expected : 0,
      lastEmi: sched[sched.length - 1] ? sched[sched.length - 1].expected : 0,
      lmonthPct,
      saleDate,
      firstDueDate,
      createdAt: nowIso,
      updatedAt: nowIso
    }
  }

  const customers = [
    makeDemoCustomer(
      'demo_cust_1',
      'Rafiqul Islam',
      '01712000111',
      'Walton Fridge 215L',
      'Bazar Road, Ward 3',
      'Guarantor: Karim Mia',
      28000,
      6,
      75,
      addMonthsIso(t, -2),
      addDaysIso(addMonthsIso(t, -1), -12),
      30000,
      6500,
      19,
      26500
    ),
    makeDemoCustomer(
      'demo_cust_2',
      'Kamrul Hasan',
      '01755000444',
      'Walton Split AC 1.5 Ton',
      'Hospital Road',
      'Shop owner reference',
      54000,
      9,
      75,
      addMonthsIso(t, -3),
      addDaysIso(addMonthsIso(t, -2), -5),
      56000,
      11700,
      22,
      49500
    ),
    makeDemoCustomer(
      'demo_cust_3',
      'Sadia Akter',
      '01819000222',
      'Samsung A15 5G',
      'Station Para',
      '',
      18000,
      4,
      75,
      addMonthsIso(t, -1),
      t,
      20500,
      5000,
      16,
      ''
    ),
    makeDemoCustomer(
      'demo_cust_4',
      'Tanvir Ahmed',
      '01611000555',
      'Vision 43" Google TV',
      'College Gate',
      '1st month cleared on time',
      32000,
      6,
      75,
      addMonthsIso(t, -2),
      addDaysIso(addMonthsIso(t, -1), 3),
      35000,
      8100,
      19,
      28000
    ),
    makeDemoCustomer(
      'demo_cust_5',
      'Mizanur Rahman',
      '01911000333',
      'Gazi 32" Smart TV',
      'Notun Bazar',
      'Settled early',
      15000,
      3,
      75,
      addMonthsIso(t, -3),
      addMonthsIso(t, -2),
      17000,
      4000,
      15,
      15000
    )
  ]

  const tanvirFirst = customers[3].typicalEmi
  const payments = [
    {
      id: 'demo_pay_1',
      customerId: 'demo_cust_1',
      amount: 3000,
      paymentDate: addDaysIso(t, -10),
      method: 'Cash',
      note: 'Partial payment',
      createdAt: `${addDaysIso(t, -10)}T14:20:00.000Z`
    },
    {
      id: 'demo_pay_2',
      customerId: 'demo_cust_4',
      amount: tanvirFirst,
      paymentDate: t,
      method: 'Nagad',
      note: '1st installment',
      createdAt: `${t}T09:15:00.000Z`
    },
    {
      id: 'demo_pay_3',
      customerId: 'demo_cust_5',
      amount: 10000,
      paymentDate: addMonthsIso(t, -2),
      method: 'bKash',
      note: 'Advance settlement',
      createdAt: `${addMonthsIso(t, -2)}T11:00:00.000Z`
    },
    {
      id: 'demo_pay_4',
      customerId: 'demo_cust_5',
      amount: 5000,
      paymentDate: addMonthsIso(t, -1),
      method: 'Cash',
      note: 'Final settlement',
      createdAt: `${addMonthsIso(t, -1)}T16:40:00.000Z`
    }
  ]

  return { customers, payments }
}

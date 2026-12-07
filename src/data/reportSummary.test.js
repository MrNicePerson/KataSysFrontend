import test from 'node:test'
import assert from 'node:assert/strict'
import { inPeriod, narrowToPeriod, periodFigures } from './reportSummary.js'

// One day's trading, written the way the app writes it. A bill's cash and bank each leave a
// payment row of their own; a cheque leaves none and waits in the register instead.
const shop = {
  sales: [
    {
      id: 'sale-1', date: '2026-12-07', total: 10000, subtotal: 10000, paid: 6000, due: 4000,
      items: [{ quantity: 2, lineTotal: 10000, unitCostAtSale: 3000 }],
      payments: { cash: 4000, bank: 2000, cheque: 0 },
    },
    {
      id: 'sale-2', date: '2026-12-07', total: 5000, subtotal: 5000, paid: 5000, due: 0,
      items: [{ quantity: 1, lineTotal: 5000, unitCostAtSale: 2000 }],
      payments: { cash: 5000, bank: 0, cheque: 0 },
    },
    // Last month: must stay out of a December figure.
    {
      id: 'sale-old', date: '2026-11-30', total: 99000, subtotal: 99000, paid: 0, due: 99000,
      items: [{ quantity: 1, lineTotal: 99000, unitCostAtSale: 50000 }],
    },
  ],
  returns: [],
  expenses: [
    { id: 'exp-1', date: '2026-12-07', amount: 1200, method: 'cash' },
    { id: 'exp-old', date: '2026-11-30', amount: 50000, method: 'cash' },
  ],
  payments: [
    // Taken on the bills above.
    { id: 'p1', type: 'customer-payment', method: 'cash', amount: 4000, date: '2026-12-07', referenceId: 'sale-1' },
    { id: 'p2', type: 'customer-payment', method: 'bank', amount: 2000, date: '2026-12-07', referenceId: 'sale-1' },
    { id: 'p3', type: 'customer-payment', method: 'cash', amount: 5000, date: '2026-12-07', referenceId: 'sale-2' },
    // Recovered later against an old khata.
    { id: 'p4', type: 'customer-payment', method: 'bank', amount: 7000, date: '2026-12-07' },
    // Money handed back to a customer.
    { id: 'p5', type: 'customer-refund', method: 'cash', amount: 500, date: '2026-12-07' },
    // Paid out to suppliers.
    { id: 'p6', type: 'supplier-payment', method: 'cash', amount: 3000, date: '2026-12-07' },
    { id: 'p7', type: 'supplier-payment', method: 'bank', amount: 9000, date: '2026-12-07' },
    { id: 'p-old', type: 'customer-payment', method: 'cash', amount: 60000, date: '2026-11-30' },
  ],
  cheques: [
    { id: 'c1', direction: 'received', amount: 15000, issued: '2026-12-07', status: 'Pending' },
    { id: 'c2', direction: 'received', amount: 5000, issued: '2026-12-07', status: 'Cleared' },
    { id: 'c3', direction: 'given', amount: 20000, issued: '2026-12-07', status: 'Pending' },
  ],
  products: [{ id: 'prod-1', name: 'Lawn Suit' }],
}

const today = (database = shop) => periodFigures(database, '2026-12-07', '2026-12-07')

test('a date range keeps the dated rows and carries the rest through whole', () => {
  const narrowed = narrowToPeriod(shop, '2026-12-07', '2026-12-07')
  assert.equal(narrowed.sales.length, 2, 'last month is out')
  assert.equal(narrowed.expenses.length, 1)
  assert.deepEqual(narrowed.products, shop.products, 'products describe today, not a period')
  assert.equal(inPeriod({ date: '2026-12-07' }, '2026-12-01', '2026-12-31'), true)
  assert.equal(inPeriod({ date: '2026-11-30' }, '2026-12-01', '2026-12-31'), false)
  // A cheque is dated by the day it was issued.
  assert.equal(inPeriod({ issued: '2026-12-07' }, '2026-12-07', '2026-12-07'), true)
  assert.equal(inPeriod({}, '2026-12-01', '2026-12-31'), false, 'an undated row belongs to no period')
})

test('the day adds up its sales, its cost and what it earned', () => {
  const day = today()
  assert.equal(day.billCount, 2)
  assert.equal(day.netSales, 15000)
  assert.equal(day.costOfGoods, 8000, '2 x 3000 plus 1 x 2000')
  assert.equal(day.grossProfit, 7000)
  assert.equal(day.expenses, 1200)
  assert.equal(day.netResult, 5800, 'what is left after the cost of the goods and the day\'s expenses')
})

test('credit is what the bills left on the khata', () => {
  const day = today()
  assert.equal(day.creditGiven, 4000)
  assert.equal(day.creditBills, 1, 'only one of the two bills was left part-paid')
})

test('money in from customers counts each payment once and takes refunds back off', () => {
  const day = today()
  // 4000 + 5000 taken on bills, less the 500 handed back.
  assert.equal(day.customerIn.cash, 8500)
  // 2000 on a bill plus 7000 recovered against an old khata.
  assert.equal(day.customerIn.bank, 9000)
  assert.equal(day.customerIn.total, 17500)
  assert.equal(day.customerRefunds, 500)
})

test('a bill paid in cash is not counted twice, on the bill and again as a payment', () => {
  // The bill says paid 6000; the payment rows say 4000 cash and 2000 bank. Counting both
  // would report 12000 against a 10000 bill.
  const oneBill = {
    ...shop,
    sales: [shop.sales[0]],
    payments: [shop.payments[0], shop.payments[1]],
    cheques: [], expenses: [],
  }
  const day = today(oneBill)
  assert.equal(day.customerIn.total, 6000, 'exactly what the customer handed over')
  assert.equal(day.netSales, 10000)
})

test('money out to suppliers is reported apart from money in', () => {
  const day = today()
  assert.equal(day.supplierOut.cash, 3000)
  assert.equal(day.supplierOut.bank, 9000)
  assert.equal(day.supplierOut.total, 12000)
})

test('cheques are reported on their own, because they are not money in hand yet', () => {
  const day = today()
  assert.equal(day.chequesIn.count, 2)
  assert.equal(day.chequesIn.total, 20000)
  assert.equal(day.chequesIn.pending, 15000, 'only the one still waiting to clear')
  assert.equal(day.chequesIn.pendingCount, 1)
  assert.equal(day.chequesOut.total, 20000)
  // A cheque never reaches the payments rows, so it cannot inflate cash or bank.
  assert.equal(day.customerIn.total, 17500)
})

test('a month holds the days inside it and nothing before them', () => {
  const month = periodFigures(shop, '2026-12-01', '2026-12-31')
  assert.equal(month.netSales, 15000, 'the 30 November bill stays out')
  assert.equal(month.expenses, 1200)
  assert.equal(month.customerIn.cash, 8500)
  const november = periodFigures(shop, '2026-11-01', '2026-11-30')
  assert.equal(november.netSales, 99000)
  assert.equal(november.creditGiven, 99000)
  assert.equal(november.customerIn.cash, 60000)
})

test('an empty shop reports zeros rather than failing', () => {
  const empty = periodFigures({}, '2026-12-07', '2026-12-07')
  assert.equal(empty.netSales, 0)
  assert.equal(empty.grossProfit, 0)
  assert.equal(empty.customerIn.total, 0)
  assert.equal(empty.supplierOut.total, 0)
  assert.equal(empty.chequesIn.total, 0)
  assert.equal(empty.creditGiven, 0)
})

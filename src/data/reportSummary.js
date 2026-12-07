import { calculateBusinessTotals } from './businessLogic.js'

// The figures behind the report cards, for one stretch of dates.
//
// Money is counted from one place only, so nothing is counted twice. Every cash and bank
// movement lands in `payments`, whether it was taken on the bill or later against the khata:
// a bill's cash and bank each write their own `customer-payment` row. A cheque never writes a
// payment row at all; it sits in `cheques` as Pending until it clears, so it is reported
// separately rather than mixed into money that is actually in hand.

const amount = (value) => Number(value || 0)
const dayOf = (entry) => String(entry.date || entry.issued || '').slice(0, 10)

export const inPeriod = (entry, from, to) => {
  const date = dayOf(entry)
  if (!date) return false
  return (!from || date >= from) && (!to || date <= to)
}

// Collections the report narrows by date. The rest (products, customers, suppliers) describe
// how things stand today and are carried through whole.
const DATED = ['sales', 'purchases', 'expenses', 'payments', 'returns', 'supplierReturns', 'cheques', 'financeEntries', 'stockMovements', 'claims', 'dailyClosings']

export function narrowToPeriod(database = {}, from = '', to = '') {
  const narrowed = { ...database }
  for (const name of DATED) {
    if (Array.isArray(database[name])) narrowed[name] = database[name].filter((entry) => inPeriod(entry, from, to))
  }
  return narrowed
}

function moneyByMethod(payments, type) {
  const rows = payments.filter((entry) => entry.type === type)
  const cash = rows.filter((entry) => entry.method === 'cash').reduce((sum, entry) => sum + amount(entry.amount), 0)
  const bank = rows.filter((entry) => entry.method === 'bank').reduce((sum, entry) => sum + amount(entry.amount), 0)
  return { cash, bank, total: cash + bank }
}

function chequesFor(cheques, direction) {
  const rows = cheques.filter((entry) => entry.direction === direction)
  const total = rows.reduce((sum, entry) => sum + amount(entry.amount), 0)
  const pending = rows.filter((entry) => entry.status === 'Pending')
  return { count: rows.length, total, pendingCount: pending.length, pending: pending.reduce((sum, entry) => sum + amount(entry.amount), 0) }
}

export function periodFigures(database = {}, from = '', to = '') {
  const period = narrowToPeriod(database, from, to)
  const sales = period.sales || []
  const payments = period.payments || []
  const cheques = period.cheques || []
  const totals = calculateBusinessTotals({
    sales, returns: period.returns || [], expenses: period.expenses || [],
  })

  const received = moneyByMethod(payments, 'customer-payment')
  const refunded = moneyByMethod(payments, 'customer-refund')
  const paidOut = moneyByMethod(payments, 'supplier-payment')

  return {
    billCount: sales.length,
    netSales: totals.netSales,
    grossProfit: totals.estimatedGrossProfit,
    costOfGoods: totals.costOfGoods,
    expenses: totals.expenses,
    netResult: totals.estimatedNetResult,
    // What a bill left on the khata: the part the customer did not settle on the day.
    creditGiven: sales.reduce((sum, sale) => sum + amount(sale.due), 0),
    creditBills: sales.filter((sale) => amount(sale.due) > 0).length,
    // Money in from customers, with refunds taken back off it, because a refund is money
    // that left the drawer again.
    customerIn: {
      cash: received.cash - refunded.cash,
      bank: received.bank - refunded.bank,
      total: received.total - refunded.total,
    },
    customerRefunds: refunded.total,
    supplierOut: paidOut,
    // Cheques are not money in hand yet, so they are reported on their own.
    chequesIn: chequesFor(cheques, 'received'),
    chequesOut: chequesFor(cheques, 'given'),
  }
}

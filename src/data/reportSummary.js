import { calculateBusinessTotals, financialPeriodDatabase } from './businessLogic.js'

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

// Bill reports use the saved net amount: returns already deducted from a bill must
// never be added back to payable sales. Profit excludes old-return settlement.
export function reportBillFigures(sale, products = [], returns = []) {
  const totals = calculateBusinessTotals({ sales: [sale], returns: [], expenses: [], products })
  const soldAmount = sale.subtotal != null ? Number(sale.subtotal) - Number(sale.discount || 0)
    : (sale.items || []).some((item) => !item.isReturn && (item.lineTotal != null || item.unitPrice != null || item.price != null))
      ? (sale.items || []).filter((item) => !item.isReturn).reduce((sum, item) => sum + Number(item.lineTotal ?? Number(item.quantity || 0) * Number(item.unitPrice ?? item.price ?? 0)), 0) - Number(sale.discount || 0)
      : totals.billsTotal
  const productCost = new Map(products.map((product) => [product.id, Number(product.averageCost || 0)]))
  const returnedMargin = returns.filter((entry) => entry.saleId === sale.id).reduce((sum, entry) => {
    const originalItem = (sale.items || []).find((item) => entry.lineId ? item.lineId === entry.lineId : item.productId === entry.productId && !item.isReturn)
    const unitCost = Number(entry.unitCostAtSale || originalItem?.unitCostAtSale || productCost.get(entry.productId) || 0)
    return sum + Number(entry.amount || 0) - Number(entry.quantity || 0) * unitCost
  }, 0)
  return { total: totals.billsTotal, soldAmount, cost: totals.billsCostExReturns, returnedMargin, profit: soldAmount - totals.billsCostExReturns - returnedMargin }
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

// What the shop owes and is owed as things stand. These are not a period at all: a balance
// is whatever it is right now, so narrowing it by date would be meaningless.
export function standingBalances(database = {}) {
  const owing = (rows = []) => rows.reduce((sum, entry) => sum + Math.max(0, amount(entry.balance)), 0)
  const owingCount = (rows = []) => rows.filter((entry) => amount(entry.balance) > 0).length
  const advance = (rows = []) => rows.reduce((sum, entry) => sum + Math.max(0, -amount(entry.balance)), 0)
  return {
    receivable: owing(database.customers),
    receivableFrom: owingCount(database.customers),
    payable: owing(database.suppliers),
    payableTo: owingCount(database.suppliers),
    // A negative supplier balance is money paid ahead of the goods.
    supplierAdvance: advance(database.suppliers),
  }
}

export function periodFigures(database = {}, from = '', to = '') {
  const period = narrowToPeriod(database, from, to)
  const sales = period.sales || []
  const billFigures = sales.map((sale) => reportBillFigures(sale, database.products || [], database.returns || []))
  const payments = period.payments || []
  const cheques = period.cheques || []
  const purchases = period.purchases || []
  const returns = period.returns || []
  const normalized = financialPeriodDatabase(database, from, to)
  const totals = calculateBusinessTotals({
    sales: normalized.sales, returns: normalized.returns, expenses: normalized.expenses || [],
    products: database.products || [],
  })

  const received = moneyByMethod(payments, 'customer-payment')
  const refunded = moneyByMethod(payments, 'customer-refund')
  const paidOut = moneyByMethod(payments, 'supplier-payment')

  return {
    billCount: sales.length,
    netSales: totals.netSales,
    billsTotal: billFigures.reduce((sum, bill) => sum + bill.total, 0),
    billsProfit: billFigures.reduce((sum, bill) => sum + bill.profit, 0),
    billsCost: billFigures.reduce((sum, bill) => sum + bill.cost, 0),
    billCost: totals.billCost,
    grossProfit: totals.estimatedGrossProfit,
    costOfGoods: totals.costOfGoods,
    expenses: totals.expenses,
    netResult: totals.estimatedNetResult,
    // What went on the khata: the unpaid part of a bill, plus any return settled as khata
    // credit rather than cash. Both add to what the customer owes.
    creditFromBills: sales.reduce((sum, sale) => sum + amount(sale.due), 0),
    creditFromReturns: returns.filter((entry) => entry.refundType !== 'cash').reduce((sum, entry) => sum + amount(entry.amount), 0),
    creditGiven: sales.reduce((sum, sale) => sum + amount(sale.due), 0)
      + returns.filter((entry) => entry.refundType !== 'cash').reduce((sum, entry) => sum + amount(entry.amount), 0),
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
    // Stock that arrived, what was settled on the spot, and what it left on the supplier's
    // khata. The paid part is already inside the supplier figures above; it is repeated here
    // only to explain the arrival, never added to anything.
    stockIn: {
      total: purchases.reduce((sum, entry) => sum + amount(entry.total), 0),
      paid: purchases.reduce((sum, entry) => sum + amount(entry.paid), 0),
      due: purchases.reduce((sum, entry) => sum + amount(entry.due), 0),
      count: purchases.length,
    },
    // Goods sent back to a supplier, which reduce what is owed rather than bring money in.
    stockReturned: (period.supplierReturns || []).reduce((sum, entry) => sum + amount(entry.amount), 0),
    // Returns taken back from customers. A cash refund already shows as money out in the
    // customer figures; a khata refund only lowers what the customer owes.
    returns: {
      total: returns.reduce((sum, entry) => sum + amount(entry.amount), 0),
      cash: returns.filter((entry) => entry.refundType === 'cash').reduce((sum, entry) => sum + amount(entry.amount), 0),
      khata: returns.filter((entry) => entry.refundType !== 'cash').reduce((sum, entry) => sum + amount(entry.amount), 0),
      count: returns.length,
    },
    discounts: sales.reduce((sum, sale) => sum + amount(sale.discount), 0),
  }
}

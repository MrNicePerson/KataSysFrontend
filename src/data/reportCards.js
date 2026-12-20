import { periodFigures, standingBalances } from './reportSummary.js'

const money = (value) => `Rs. ${Math.round(Number(value || 0)).toLocaleString()}`

// Each card answers one question for today and for the month at once, because at the counter
// the two are always read together: what happened today, and where the month stands.
export function reportCards(database, today, monthStart) {
  const day = periodFigures(database, today, today)
  const month = periodFigures(database, monthStart, today)
  const standing = standingBalances(database)
  const split = (figures) => `Cash ${money(figures.cash)} · Bank ${money(figures.bank)}`
  return [
    {
      key: 'sales', label: 'Sales', tone: 'green',
      day: money(day.billsTotal), month: money(month.billsTotal),
      dayNote: `${day.billCount} ${day.billCount === 1 ? 'bill' : 'bills'}`,
      monthNote: `${month.billCount} ${month.billCount === 1 ? 'bill' : 'bills'}`,
    },
    {
      key: 'profit', label: 'Profit', tone: 'green',
      day: money(day.billsProfit), month: money(month.billsProfit),
      dayTone: day.billsProfit < 0 ? 'red' : 'green',
      monthTone: month.billsProfit < 0 ? 'red' : 'green',
      dayNote: `Goods cost ${money(day.billsCost)}`,
      monthNote: `Goods cost ${money(month.billsCost)}`,
      hint: 'Sales less what the goods cost. Shop expenses are not taken off here.',
    },
    {
      key: 'expenses', label: 'Shop expenses', tone: 'amber',
      day: money(day.expenses), month: money(month.expenses),
      dayNote: `Left after expenses ${money(day.netResult)}`,
      monthNote: `Left after expenses ${money(month.netResult)}`,
    },
    {
      key: 'received', label: 'Received from customers', tone: 'green',
      day: money(day.customerIn.total), month: money(month.customerIn.total),
      dayNote: split(day.customerIn),
      monthNote: split(month.customerIn),
      hint: 'Cash and bank only, taken on the bill or later against the khata. Refunds are already taken off.',
    },
    {
      key: 'paid', label: 'Paid to suppliers', tone: 'amber',
      day: money(day.supplierOut.total), month: money(month.supplierOut.total),
      dayNote: split(day.supplierOut),
      monthNote: split(month.supplierOut),
    },
    {
      key: 'credit', label: 'Credit given', tone: 'amber',
      day: money(day.creditGiven), month: money(month.creditGiven),
      dayNote: `Bills ${money(day.creditFromBills)} · Returns ${money(day.creditFromReturns)}`,
      monthNote: `Bills ${money(month.creditFromBills)} · Returns ${money(month.creditFromReturns)}`,
      hint: 'Unpaid bills plus returns settled as khata credit. Both add to what the customer owes.',
    },
    {
      key: 'cheques-in', label: 'Cheques from customers', tone: 'blue',
      day: money(day.chequesIn.total), month: money(month.chequesIn.total),
      dayNote: `${money(day.chequesIn.pending)} still to clear`,
      monthNote: `${money(month.chequesIn.pending)} still to clear`,
      hint: 'A cheque is not counted as money received until it clears.',
    },
    {
      key: 'cheques-out', label: 'Cheques given to suppliers', tone: 'blue',
      day: money(day.chequesOut.total), month: money(month.chequesOut.total),
      dayNote: `${money(day.chequesOut.pending)} still to clear`,
      monthNote: `${money(month.chequesOut.pending)} still to clear`,
    },
    {
      key: 'stock-in', label: 'Stock received', tone: 'blue',
      day: money(day.stockIn.total), month: money(month.stockIn.total),
      dayNote: `${money(day.stockIn.due)} added to the supplier khata`,
      monthNote: `${money(month.stockIn.due)} added to the supplier khata`,
      hint: 'What the goods were worth as they arrived. The part paid on the spot is already counted under money paid to suppliers.',
    },
    {
      key: 'returns', label: 'Customer returns', tone: 'amber',
      day: money(day.returns.total), month: money(month.returns.total),
      dayNote: `${money(day.returns.cash)} refunded in cash · ${money(day.returns.khata)} off the khata`,
      monthNote: `${money(month.returns.cash)} refunded in cash · ${money(month.returns.khata)} off the khata`,
    },
    {
      key: 'discounts', label: 'Discount given', tone: 'amber',
      day: money(day.discounts), month: money(month.discounts),
      dayNote: `On ${day.billCount} ${day.billCount === 1 ? 'bill' : 'bills'}`,
      monthNote: `On ${month.billCount} ${month.billCount === 1 ? 'bill' : 'bills'}`,
    },
    // The last two are not a period at all. A balance is whatever it is right now, so these
    // carry one figure instead of today and the month.
    {
      key: 'receivable', label: 'Customers owe the shop', tone: 'amber', standing: true,
      value: money(standing.receivable),
      note: `${standing.receivableFrom} ${standing.receivableFrom === 1 ? 'customer' : 'customers'} with a balance`,
      hint: 'As things stand right now, not for a day or a month.',
    },
    {
      key: 'payable', label: 'The shop owes suppliers', tone: 'amber', standing: true,
      value: money(standing.payable),
      note: standing.supplierAdvance > 0
        ? `${standing.payableTo} ${standing.payableTo === 1 ? 'supplier' : 'suppliers'} · ${money(standing.supplierAdvance)} paid in advance`
        : `${standing.payableTo} ${standing.payableTo === 1 ? 'supplier' : 'suppliers'} with a balance`,
      hint: 'As things stand right now, not for a day or a month.',
    },
  ]
}

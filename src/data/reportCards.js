import { periodFigures } from './reportSummary.js'

const money = (value) => `Rs. ${Math.round(Number(value || 0)).toLocaleString()}`

// Each card answers one question for today and for the month at once, because at the counter
// the two are always read together: what happened today, and where the month stands.
export function reportCards(database, today, monthStart) {
  const day = periodFigures(database, today, today)
  const month = periodFigures(database, monthStart, today)
  const split = (figures) => `Cash ${money(figures.cash)} · Bank ${money(figures.bank)}`
  return [
    {
      key: 'sales', label: 'Sales', tone: 'green',
      day: money(day.netSales), month: money(month.netSales),
      dayNote: `${day.billCount} ${day.billCount === 1 ? 'bill' : 'bills'}`,
      monthNote: `${month.billCount} ${month.billCount === 1 ? 'bill' : 'bills'}`,
    },
    {
      key: 'profit', label: 'Profit', tone: 'green',
      day: money(day.grossProfit), month: money(month.grossProfit),
      dayNote: `Goods cost ${money(day.costOfGoods)}`,
      monthNote: `Goods cost ${money(month.costOfGoods)}`,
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
      dayNote: `${day.creditBills} ${day.creditBills === 1 ? 'bill' : 'bills'} left unpaid`,
      monthNote: `${month.creditBills} ${month.creditBills === 1 ? 'bill' : 'bills'} left unpaid`,
      hint: 'What the bills left on the khata. It is not money in hand.',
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
  ]
}

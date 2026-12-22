// Count receipt ledger entries once; older invoices may have no linked payment entry.
export function dailyBankReceipts(database, date, names, from = date) {
  const normalize = value => { const name = String(value || '').trim().toLowerCase(); return ['abl', 'allied', 'allied bank'].includes(name) ? 'allied bank' : name }
  const amounts = new Map(names.map(name => [normalize(name), { amount: 0, entries: [] }]))
  let unassigned = 0
  const unassignedEntries = []
  const add = (name, amount, entry) => {
    const key = normalize(name)
    if (!Number(amount || 0)) return
    if (amounts.has(key)) {
      const row = amounts.get(key)
      row.amount += Number(amount)
      row.entries.push(entry)
    } else {
      unassigned += Number(amount)
      unassignedEntries.push(entry)
    }
  }
  const payments = (database.payments || []).filter(entry => entry.method === 'bank' && entry.type === 'customer-payment')
  const sales = new Map((database.sales || []).map(sale => [sale.id, sale]))
  for (const payment of payments) {
    if (date && (String(payment.date || '').slice(0, 10) < from || String(payment.date || '').slice(0, 10) > date)) continue
    const account = (database.bankAccounts || []).find(account => account.id === payment.accountId)
    const sale = sales.get(payment.referenceId)
    const customer = (database.customers || []).find(row => row.id === payment.customerId)
    add(payment.bankDetails?.bankName || payment.bankName || account?.name || sale?.bankDetails?.bankName, payment.amount, {
      id: payment.id, type: sale ? 'Bill payment' : 'Payment recovery', amount: Number(payment.amount || 0),
      party: sale?.customer || customer?.name || 'Customer not specified',
      reference: sale?.number || payment.referenceId || payment.id,
      note: payment.note || '',
    })
  }
  for (const sale of sales.values()) {
    if ((date && (String(sale.date || '').slice(0, 10) < from || String(sale.date || '').slice(0, 10) > date)) || payments.some(payment => payment.referenceId === sale.id)) continue
    const amount = sale.payments?.bank ?? sale.payments?.bankTransfer ?? 0
    add(sale.bankDetails?.bankName, amount, { id: sale.id, type: 'Bill payment', amount: Number(amount), party: sale.customer || 'Customer not specified', reference: sale.number || sale.id, note: '' })
  }
  return { accounts: names.map(name => ({ name, ...amounts.get(normalize(name)) })), unassigned, unassignedEntries, total: [...amounts.values()].reduce((sum, row) => sum + row.amount, 0) + unassigned }
}

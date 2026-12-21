// Workspace sales and cheque records are stored separately. Rejoin them when
// reopening a receipt, including legacy sales without embedded cheque details.
export function receiptBill(bill, cheques = []) {
  const linked = cheques.filter((entry) => entry.referenceId === bill.id)
  const rows = new Map()
  for (const entry of [...(bill.cheques || []), ...linked]) {
    const number = String(entry.number || entry.chequeNumber || '').trim().toLowerCase()
    const bank = String(entry.bank || entry.bankName || '').trim().toLowerCase()
    const key = number && bank ? `${entry.direction || 'received'}:${bank}:${number}` : entry.id || `${number}:${entry.amount}`
    rows.set(key, entry)
  }
  return { ...bill, cheques: [...rows.values()].filter((entry) => !['Cancelled', 'Replaced'].includes(entry.status)) }
}

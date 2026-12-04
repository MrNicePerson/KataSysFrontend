import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'

const money = (value) => `Rs. ${Number(value || 0).toLocaleString()}`
const number = (value) => Number(value || 0)
const blankRow = () => ({ key: crypto.randomUUID(), mode: 'new', productId: '', productName: '', code: '', unit: 'Thaan', orderedQty: '', unitPrice: '' })

export const statusLabels = { ordered: 'Ordered', partial: 'Partly arrived', completed: 'Complete', cancelled: 'Cancelled' }
const statusStyles = {
  ordered: 'bg-[#eef2fb] text-[#2f4b86]',
  partial: 'bg-[#fdf3e3] text-[#8a5a12]',
  completed: 'bg-[#eaf3e7] text-[#155b4b]',
  cancelled: 'bg-[#f3f0f0] text-[#6b6b6b]',
}

export const rowTotal = (row) => number(row.orderedQty) * number(row.unitPrice)
export const orderTotal = (rows = []) => rows.reduce((sum, row) => sum + rowTotal(row), 0)
// What is still to come on a line: what was ordered, less what has arrived and less what
// arrived broken, because damaged goods are settled with the supplier, not waited for.
export const outstandingQty = (item) => Math.max(0, number(item.orderedQty) - number(item.receivedQty) - number(item.damagedQty))

export default function PurchaseOrders({ suppliers = [], products = [], orders = [], banks = [], onCreate, onReceive, onUpdate, onDelete }) {
  const [supplierId, setSupplierId] = useState('')
  const [expectedDate, setExpectedDate] = useState('')
  const [biltyNumber, setBiltyNumber] = useState('')
  const [note, setNote] = useState('')
  const [rows, setRows] = useState([blankRow()])
  const [advance, setAdvance] = useState({ cash: '', bank: '', cheque: '' })
  const [cheque, setCheque] = useState({ number: '', bank: '', issued: '', dueDate: '' })
  const [bankDetails, setBankDetails] = useState({ bankAccountId: '', bankName: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [openOrder, setOpenOrder] = useState('')
  const [arrivals, setArrivals] = useState({})
  const [arrivalNote, setArrivalNote] = useState({ biltyNumber: '', note: '' })

  const supplierProducts = products.filter((entry) => !supplierId || !entry.supplierId || entry.supplierId === supplierId)
  const total = orderTotal(rows)
  const advanceTotal = number(advance.cash) + number(advance.bank) + number(advance.cheque)

  const setRow = (key, changes) => setRows((current) => current.map((row) => row.key === key ? { ...row, ...changes } : row))
  const resetForm = () => {
    setRows([blankRow()]); setExpectedDate(''); setBiltyNumber(''); setNote('')
    setAdvance({ cash: '', bank: '', cheque: '' })
    setCheque({ number: '', bank: '', issued: '', dueDate: '' })
    setBankDetails({ bankAccountId: '', bankName: '' })
  }

  const submitOrder = async (event) => {
    event.preventDefault()
    setMessage('')
    const items = rows.filter((row) => number(row.orderedQty) > 0).map((row) => {
      const picked = row.mode === 'existing' ? products.find((entry) => entry.id === row.productId) : null
      return {
        productId: picked?.id || undefined,
        productName: picked?.name || row.productName.trim(),
        code: picked?.code || row.code.trim(),
        unit: row.unit.trim() || 'Thaan',
        orderedQty: number(row.orderedQty),
        unitPrice: number(row.unitPrice),
        salePrice: picked?.salePrice,
      }
    })
    if (!supplierId) return setMessage('Choose the supplier this order goes to.')
    if (!items.length) return setMessage('Add at least one item with a quantity.')
    if (items.some((item) => !item.productName)) return setMessage('Every line needs an item name, or pick one from stock.')
    if (advanceTotal > total) return setMessage('The advance cannot be more than the value of the order.')
    if (number(advance.cheque) > 0 && (!cheque.number.trim() || !cheque.bank.trim())) return setMessage('A cheque advance needs the cheque number and the bank.')
    if (number(advance.bank) > 0 && !bankDetails.bankName.trim()) return setMessage('Choose the bank account the advance goes from.')

    setBusy(true)
    try {
      const saved = await onCreate({
        supplierId, items, expectedDate, biltyNumber: biltyNumber.trim(), note: note.trim(),
        ...(advanceTotal > 0 ? {
          advance: {
            cash: number(advance.cash), bank: number(advance.bank), cheque: number(advance.cheque),
            ...(number(advance.cheque) > 0 ? { cheques: [{ ...cheque, amount: number(advance.cheque) }] } : {}),
            ...(number(advance.bank) > 0 ? { bankDetails } : {}),
          },
        } : {}),
      })
      if (!saved) return
      resetForm()
      setMessage(`Order ${saved.orderNumber} placed${advanceTotal > 0 ? ` with ${money(advanceTotal)} paid in advance` : ''}.`)
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }

  const submitArrival = async (order) => {
    setMessage('')
    const items = order.items
      .map((item) => ({ lineId: item.lineId, receivedQty: number(arrivals[item.lineId]?.received), damagedQty: number(arrivals[item.lineId]?.damaged) }))
      .filter((item) => item.receivedQty > 0 || item.damagedQty > 0)
    if (!items.length) return setMessage('Enter what arrived before saving.')
    if (order.items.some((item) => number(arrivals[item.lineId]?.received) + number(arrivals[item.lineId]?.damaged) > outstandingQty(item))) {
      return setMessage('More is being entered than is still due on this order.')
    }
    setBusy(true)
    try {
      const saved = await onReceive(order.id, { items, biltyNumber: arrivalNote.biltyNumber.trim() || order.biltyNumber, note: arrivalNote.note.trim() })
      if (!saved) return
      setArrivals({}); setArrivalNote({ biltyNumber: '', note: '' })
      setMessage(`Stock received against ${order.orderNumber}. It is in stock and on the supplier's khata.`)
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }

  return (
    <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 lg:py-10">
      <p className="text-[#70847b] text-xs sm:text-[13px] font-bold tracking-[3px] uppercase mb-1">YOUR WHOLESALE WORKSPACE</p>
      <h1 className="text-[#173b32] text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">Purchase orders</h1>
      <p className="mt-1 text-xs sm:text-sm text-[#718078] mb-6 sm:mb-8">
        What has been ordered from a supplier but has not arrived yet. An order owes the supplier nothing on its own; the khata moves when the goods come in, or when you pay something in advance.
      </p>

      <form onSubmit={submitOrder} className="p-5 sm:p-7 rounded-2xl bg-white border border-[#e2e6df] shadow-panel space-y-5 mb-8">
        <h2 className="text-[#173b32] text-lg font-bold">Place an order</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#173b32]">
            Supplier
            <select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className="w-full h-11 px-3.5 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]">
              <option value="">Choose supplier</option>
              {suppliers.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#173b32]">
            Expected arrival
            <input type="date" value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} className="w-full h-11 px-3.5 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#173b32]">
            Bilty number
            <input value={biltyNumber} onChange={(event) => setBiltyNumber(event.target.value)} placeholder="Pending dispatch" className="w-full h-11 px-3.5 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#173b32]">
            Note
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Winter stock" className="w-full h-11 px-3.5 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]" />
          </label>
        </div>

        <section className="space-y-3">
          <h3 className="text-xs sm:text-sm font-semibold text-[#173b32]">Items ordered</h3>
          {rows.map((row) => (
            <div key={row.key} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-xl border border-[#edf0eb] p-3">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078] lg:col-span-2">
                Item
                {row.mode === 'existing' ? (
                  <select value={row.productId} onChange={(event) => setRow(row.key, { productId: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]">
                    <option value="">Choose from stock</option>
                    {supplierProducts.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}{entry.code ? ` · ${entry.code}` : ''}</option>)}
                  </select>
                ) : (
                  <input value={row.productName} onChange={(event) => setRow(row.key, { productName: event.target.value })} placeholder="Item name" aria-label="Item name" className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
                )}
                <button type="button" onClick={() => setRow(row.key, { mode: row.mode === 'existing' ? 'new' : 'existing', productId: '', productName: '' })} className="self-start text-[11px] font-bold text-[#155b4b] hover:underline cursor-pointer">
                  {row.mode === 'existing' ? 'Enter a new item instead' : 'Pick from stock instead'}
                </button>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Article code
                <input value={row.code} onChange={(event) => setRow(row.key, { code: event.target.value })} disabled={row.mode === 'existing'} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32] disabled:bg-[#f7faf5]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Unit
                <input value={row.unit} onChange={(event) => setRow(row.key, { unit: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Quantity
                <input type="number" min="0" step="1" value={row.orderedQty} onChange={(event) => setRow(row.key, { orderedQty: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Rate
                <div className="flex items-center gap-2">
                  <input type="number" min="0" step="0.01" value={row.unitPrice} onChange={(event) => setRow(row.key, { unitPrice: event.target.value })} className="h-10 w-full px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
                  {rows.length > 1 && <button type="button" aria-label="Remove this line" onClick={() => setRows((current) => current.filter((entry) => entry.key !== row.key))} className="shrink-0 rounded-lg border border-[#dfe4dc] p-2 text-[#8a5a12] hover:bg-[#fdf3e3] cursor-pointer"><Trash2 size={14} /></button>}
                </div>
                <span className="text-[11px] font-bold text-[#155b4b]">{money(rowTotal(row))}</span>
              </label>
            </div>
          ))}
          <button type="button" onClick={() => setRows((current) => [...current, blankRow()])} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe4dc] px-3 py-2 text-xs font-bold text-[#155b4b] hover:bg-[#eaf3e7] cursor-pointer">
            <Plus size={14} /> Add another item
          </button>
        </section>

        <section className="space-y-3 rounded-xl border border-[#edf0eb] p-4">
          <h3 className="text-xs sm:text-sm font-semibold text-[#173b32]">Advance paid now (optional)</h3>
          <p className="text-[11px] text-[#718078]">Leave these empty if nothing is paid yet. Cash leaves the drawer today; a cheque sits in the register until it clears.</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {['cash', 'bank', 'cheque'].map((kind) => (
              <label key={kind} className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078] capitalize">
                {kind}
                <input type="number" min="0" step="0.01" value={advance[kind]} aria-label={`Advance ${kind}`} onChange={(event) => setAdvance((current) => ({ ...current, [kind]: event.target.value }))} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
              </label>
            ))}
          </div>
          {number(advance.bank) > 0 && (
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078] max-w-sm">
              Bank account
              <select value={bankDetails.bankAccountId} onChange={(event) => { const picked = banks.find((entry) => entry.id === event.target.value); setBankDetails({ bankAccountId: event.target.value, bankName: picked?.bankName || picked?.name || '' }) }} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]">
                <option value="">Choose bank account</option>
                {banks.map((entry) => <option value={entry.id} key={entry.id}>{entry.bankName || entry.name}</option>)}
              </select>
            </label>
          )}
          {number(advance.cheque) > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">Cheque number<input value={cheque.number} onChange={(event) => setCheque((current) => ({ ...current, number: event.target.value }))} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm" /></label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">Bank<input value={cheque.bank} onChange={(event) => setCheque((current) => ({ ...current, bank: event.target.value }))} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm" /></label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">Cheque date<input type="date" value={cheque.issued} onChange={(event) => setCheque((current) => ({ ...current, issued: event.target.value }))} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm" /></label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">Clearing date<input type="date" value={cheque.dueDate} onChange={(event) => setCheque((current) => ({ ...current, dueDate: event.target.value }))} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm" /></label>
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-[#173b32]">
            Order value <span className="text-[#155b4b]">{money(total)}</span>
            {advanceTotal > 0 && <span className="ml-3 font-semibold text-[#718078]">Advance {money(advanceTotal)} · remaining {money(Math.max(0, total - advanceTotal))}</span>}
          </p>
          <button type="submit" disabled={busy || !total} className="h-11 px-6 rounded-xl bg-[#155b4b] hover:bg-[#104b3e] disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer active:scale-98">
            {busy ? 'Saving…' : 'Place order'}
          </button>
        </div>
      </form>

      {message && <p className="p-3.5 rounded-xl bg-[#eaf3e7] text-[#155b4b] text-xs sm:text-sm font-medium mb-6" role="status">{message}</p>}

      <div className="w-full overflow-x-auto rounded-2xl border border-[#e2e6df] bg-white shadow-panel">
        <table className="w-full text-left text-xs sm:text-sm min-w-[800px]">
          <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">Order</th>
              <th className="px-4 sm:px-6 py-3.5">Supplier</th>
              <th className="px-4 sm:px-6 py-3.5">Expected</th>
              <th className="px-4 sm:px-6 py-3.5">Still to come</th>
              <th className="px-4 sm:px-6 py-3.5">Order value</th>
              <th className="px-4 sm:px-6 py-3.5">Status</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0eb]">
            {orders.length ? orders.map((order) => {
              const open = openOrder === order.id
              const pending = (order.items || []).reduce((sum, item) => sum + outstandingQty(item), 0)
              return <Fragment key={order.id}>
                <tr className="hover:bg-[#f8faf7]">
                  <td className="px-4 sm:px-6 py-4 font-bold text-[#173b32]">{order.orderNumber}<span className="block text-[11px] font-normal text-[#718078]">{order.date}</span></td>
                  <td className="px-4 sm:px-6 py-4 font-semibold text-[#12332d]">{order.supplier}</td>
                  <td className="px-4 sm:px-6 py-4 text-[#718078]">{order.expectedDate || '—'}</td>
                  <td className="px-4 sm:px-6 py-4 font-bold">{pending}</td>
                  <td className="px-4 sm:px-6 py-4 text-[#155b4b] font-bold">{money(order.total)}</td>
                  <td className="px-4 sm:px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusStyles[order.status] || statusStyles.ordered}`}>{statusLabels[order.status] || order.status}</span></td>
                  <td className="px-4 sm:px-6 py-4 text-right">
                    <button type="button" aria-expanded={open} aria-label={`View ${order.orderNumber}`} onClick={() => { setOpenOrder(open ? '' : order.id); setArrivals({}); setArrivalNote({ biltyNumber: '', note: '' }) }} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe4dc] px-3 py-1.5 text-xs font-bold text-[#155b4b] hover:bg-[#eaf3e7] cursor-pointer">
                      {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} View
                    </button>
                  </td>
                </tr>
                {open && <tr><td colSpan="7" className="px-4 sm:px-6 py-4 bg-[#f7faf5]">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="text-[#718078] uppercase text-[11px] font-bold tracking-wider">
                      <tr>
                        <th className="py-2 pr-4">Item</th><th className="py-2 pr-4">Ordered</th><th className="py-2 pr-4">Arrived</th><th className="py-2 pr-4">Damaged</th><th className="py-2 pr-4">Still due</th>
                        <th className="py-2 pr-4">Arriving now</th><th className="py-2">Damaged now</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf0eb]">
                      {(order.items || []).map((item) => {
                        const due = outstandingQty(item)
                        return <tr key={item.lineId}>
                          <td className="py-2.5 pr-4 font-semibold text-[#12332d]">{item.productName}{item.code ? ` · ${item.code}` : ''}<span className="block text-[11px] font-normal text-[#718078]">{money(item.unitPrice)} per {item.unit}</span></td>
                          <td className="py-2.5 pr-4 font-bold">{item.orderedQty} {item.unit}</td>
                          <td className="py-2.5 pr-4">{item.receivedQty || 0}</td>
                          <td className="py-2.5 pr-4">{item.damagedQty || 0}</td>
                          <td className="py-2.5 pr-4 font-bold text-[#155b4b]">{due}</td>
                          <td className="py-2.5 pr-4"><input type="number" min="0" max={due} step="1" disabled={!due} aria-label={`Quantity arriving for ${item.productName}`} value={arrivals[item.lineId]?.received || ''} onChange={(event) => setArrivals((current) => ({ ...current, [item.lineId]: { ...current[item.lineId], received: event.target.value } }))} className="h-9 w-24 rounded-lg border border-[#dfe4dc] px-2 text-sm disabled:bg-[#f3f3f3]" /></td>
                          <td className="py-2.5"><input type="number" min="0" max={due} step="1" disabled={!due} aria-label={`Damaged quantity for ${item.productName}`} value={arrivals[item.lineId]?.damaged || ''} onChange={(event) => setArrivals((current) => ({ ...current, [item.lineId]: { ...current[item.lineId], damaged: event.target.value } }))} className="h-9 w-24 rounded-lg border border-[#dfe4dc] px-2 text-sm disabled:bg-[#f3f3f3]" /></td>
                        </tr>
                      })}
                    </tbody>
                  </table>

                  {order.status !== 'completed' && <div className="mt-4 flex flex-wrap items-end gap-3">
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">Bilty number<input value={arrivalNote.biltyNumber} onChange={(event) => setArrivalNote((current) => ({ ...current, biltyNumber: event.target.value }))} placeholder={order.biltyNumber || 'Bilty'} className="h-9 w-40 rounded-lg border border-[#dfe4dc] px-2 text-sm" /></label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">Note<input value={arrivalNote.note} onChange={(event) => setArrivalNote((current) => ({ ...current, note: event.target.value }))} className="h-9 w-56 rounded-lg border border-[#dfe4dc] px-2 text-sm" /></label>
                    <button type="button" disabled={busy} onClick={() => submitArrival(order)} className="h-9 px-5 rounded-lg bg-[#155b4b] hover:bg-[#104b3e] disabled:opacity-50 text-white text-xs font-bold cursor-pointer">Receive this stock</button>
                    {onUpdate && <button type="button" disabled={busy} onClick={() => onUpdate(order.id, { biltyNumber: arrivalNote.biltyNumber.trim() || order.biltyNumber, note: arrivalNote.note.trim() || order.note })} className="h-9 px-4 rounded-lg border border-[#dfe4dc] text-xs font-bold text-[#155b4b] hover:bg-[#eaf3e7] cursor-pointer">Save bilty / note</button>}
                    {onDelete && !(order.receivingLogs || []).length && <button type="button" disabled={busy} onClick={() => onDelete(order.id)} className="h-9 px-4 rounded-lg border border-[#dfe4dc] text-xs font-bold text-[#8a5a12] hover:bg-[#fdf3e3] cursor-pointer">Delete order</button>}
                  </div>}

                  {(order.receivingLogs || []).length > 0 && <div className="mt-4">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#718078]">Arrivals so far</h4>
                    <ul className="mt-2 space-y-1 text-xs text-[#12332d]">
                      {order.receivingLogs.map((log) => (
                        <li key={log.id}>
                          <strong>{log.date}</strong> · {log.batchNumber || 'No batch'}{log.biltyNumber ? ` · Bilty ${log.biltyNumber}` : ''} · {log.items.reduce((sum, entry) => sum + number(entry.receivedQty), 0)} arrived
                          {log.items.some((entry) => number(entry.damagedQty) > 0) ? `, ${log.items.reduce((sum, entry) => sum + number(entry.damagedQty), 0)} damaged` : ''}
                          {log.note ? ` · ${log.note}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>}
                </td></tr>}
              </Fragment>
            }) : (
              <tr><td colSpan="7" className="px-4 sm:px-6 py-8 text-center text-[#718078]">No purchase orders yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  )
}

import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, Printer, Search } from 'lucide-react'
import { receivingLabel } from '../../data/receiving.js'

// Every word typed has to appear somewhere in the item name, its code or its batch, so
// "dhanak 114" finds the one line without the shopkeeper knowing which field holds what.
// The history used to be one flat list of lines. Grouping it by supplier, and inside that by
// the day the goods went back, answers what is actually asked of it: how much has gone back to
// this supplier in all, and what made up each day's lot.
export function groupSupplierReturns(returns = [], suppliers = []) {
  const groups = new Map()
  for (const entry of returns) {
    const name = suppliers.find((supplier) => supplier.id === entry.supplierId)?.name || entry.supplierName || entry.supplier || 'Supplier not recorded'
    const key = entry.supplierId || name
    if (!groups.has(key)) groups.set(key, { key, name, entries: [], days: new Map() })
    const group = groups.get(key)
    group.entries.push(entry)
    const date = entry.date || 'No date'
    if (!group.days.has(date)) group.days.set(date, { key: `${key}|${date}`, date, entries: [] })
    group.days.get(date).entries.push(entry)
  }
  const sum = (entries, field) => entries.reduce((total, entry) => total + Number(entry[field] || 0), 0)
  return [...groups.values()].map((group) => ({
    key: group.key,
    name: group.name,
    quantity: sum(group.entries, 'quantity'),
    amount: sum(group.entries, 'amount'),
    days: [...group.days.values()]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map((day) => ({ ...day, quantity: sum(day.entries, 'quantity'), amount: sum(day.entries, 'amount') })),
  })).sort((a, b) => a.name.localeCompare(b.name))
}

export function matchesItemSearch(search, haystack) {
  const terms = String(search || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const text = String(haystack || '').toLowerCase()
  return terms.every((term) => text.includes(term))
}

export default function SupplierReturns({ suppliers = [], products = [], purchases = [], returns = [], onSubmit }) {
  const [supplierId, setSupplierId] = useState('')
  const [selectedItems, setSelectedItems] = useState({})
  const [itemSearch, setItemSearch] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [returnBill, setReturnBill] = useState(null)
  const [openSupplier, setOpenSupplier] = useState('')
  const [openDay, setOpenDay] = useState('')

  const returnGroups = groupSupplierReturns(returns, suppliers)

  const supplier = suppliers.find((entry) => entry.id === supplierId)
  const supplierPurchases = purchases.filter((entry) => entry.supplierId === supplierId || String(entry.supplier || '').trim().toLowerCase() === String(supplier?.name || '').trim().toLowerCase())
  const supplierLines = supplierPurchases.flatMap((purchaseEntry) => (purchaseEntry.items || []).map((item, index) => {
    const priorReturns = returns.filter((entry) => entry.purchaseId === purchaseEntry.id && (entry.purchaseItemId ? entry.purchaseItemId === item.lineId : entry.productId === item.productId))
      .reduce((sum, entry) => sum + Number(entry.quantity || 0), 0)
    const product = products.find((entry) => entry.id === item.productId)
    const stockAvailable = Math.max(0, Number(product?.stockQuantity || 0) - Number(product?.reservedQuantity || 0))
    return { purchase: purchaseEntry, item, key: `${purchaseEntry.id}:${item.lineId || item.productId || item.code || index}`, returnLimit: Math.min(Math.max(0, Number(item.quantity || 0) - priorReturns), stockAvailable) }
  }))
  const selectedLines = supplierLines.filter((entry) => selectedItems[entry.key] != null)
  // A line already ticked stays on screen whatever is typed, so a quantity entered earlier
  // cannot quietly vanish behind the filter and be submitted unseen.
  const visibleLines = supplierLines.filter((entry) => selectedItems[entry.key] != null
    || matchesItemSearch(itemSearch, `${entry.item.productName || entry.item.name || ''} ${entry.item.code || ''} ${receivingLabel(entry.purchase)}`))

  const submit = async (event) => {
    event.preventDefault()
    if (!selectedLines.length || selectedLines.some(({ key, returnLimit }) => !Number.isInteger(Number(selectedItems[key])) || Number(selectedItems[key]) < 1 || Number(selectedItems[key]) > returnLimit)) {
      setMessage('Select one or more items and enter quantities within the received stock available to return.')
      return
    }
    try {
      const saved = await onSubmit({
        items: selectedLines.map(({ purchase: purchaseEntry, item, key }) => ({ purchaseId: purchaseEntry.id, purchaseItemId: item.lineId, productId: item.productId, code: item.code, quantity: Number(selectedItems[key]) })),
        reason,
      })
      if (!saved) return
      setReturnBill(saved)
      setSelectedItems({})
      setMessage('Supplier return recorded. Stock and supplier khata have been updated.')
    } catch (error) {
      setMessage(error.message)
    }
  }

  return (
    <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 lg:py-10">
      <p className="text-[#70847b] text-xs sm:text-[13px] font-bold tracking-[3px] uppercase mb-1">
        YOUR WHOLESALE WORKSPACE
      </p>
      <h1 className="text-[#173b32] text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
        Supplier return history
      </h1>
      <p className="mt-1 text-xs sm:text-sm text-[#718078] mb-6 sm:mb-8">
        Return received stock against its original purchase. The return reduces on hand stock and supplier due.
      </p>

      <form onSubmit={submit} className="p-5 sm:p-7 rounded-2xl bg-white border border-[#e2e6df] shadow-panel space-y-4 mb-8">
        <h2 className="text-[#173b32] text-lg font-bold">Record a return to supplier</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#173b32]">
            Supplier
            <select required value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setSelectedItems({}); setItemSearch('') }} className="w-full h-11 px-3.5 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]">
              <option value="">Choose supplier</option>
              {suppliers.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <section className="sm:col-span-2 lg:col-span-3 flex flex-col gap-2 text-xs sm:text-sm font-semibold text-[#173b32]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3>Choose multiple received items and return quantities</h3>
              <label className="relative flex items-center">
                <Search size={15} className="pointer-events-none absolute left-3 text-[#718078]" />
                <input
                  type="search"
                  value={itemSearch}
                  onChange={(event) => setItemSearch(event.target.value)}
                  placeholder="Search item, code or batch"
                  aria-label="Search received items"
                  className="h-9 w-56 rounded-xl border border-[#dfe4dc] bg-white pl-9 pr-3 text-sm font-normal text-[#173b32] focus:outline-none focus:border-[#155b4b]"
                />
              </label>
            </div>
            <div className="max-h-72 overflow-y-auto rounded-xl border border-[#dfe4dc] divide-y divide-[#edf0eb]">
              {!supplierId || !visibleLines.length ? <p className="p-4 text-sm font-normal text-[#718078]">{!supplierId ? 'Choose a supplier first.' : supplierLines.length ? 'No received item matches this search.' : 'No received items found for this supplier.'}</p> : visibleLines.map(({ purchase: purchaseEntry, item, key, returnLimit }) => {
                const checked = selectedItems[key] != null
                return <div key={key} className="flex flex-wrap items-center gap-3 p-3">
                  <input type="checkbox" aria-label={`Select ${item.productName || item.name || item.code}`} checked={checked} disabled={returnLimit < 1} onChange={(event) => setSelectedItems((current) => {
                    if (!event.target.checked) { const next = { ...current }; delete next[key]; return next }
                    return { ...current, [key]: '1' }
                  })} />
                  <div className="min-w-0 flex-1 font-normal">
                    <strong className="font-semibold">{item.productName || item.name || item.code}</strong> · {item.code || 'No code'} · {receivingLabel(purchaseEntry)}<br />
                    <span className="text-xs text-[#718078]">{item.quantity} received · {returnLimit} currently available to return</span>
                  </div>
                  {checked && <label className="flex items-center gap-2 text-xs">Return qty<input aria-label={`Return quantity for ${item.productName || item.name || item.code}`} type="number" min="1" max={returnLimit} step="1" value={selectedItems[key]} onChange={(event) => setSelectedItems((current) => ({ ...current, [key]: event.target.value }))} className="h-9 w-24 rounded-lg border border-[#dfe4dc] px-2 text-sm" /></label>}
                </div>
              })}
            </div>
          </section>

          <label className="flex flex-col gap-1.5 text-xs sm:text-sm font-semibold text-[#173b32]">
            Reason
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Colour mismatch, damaged batch"
              className="w-full h-11 px-3.5 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]"
            />
          </label>
        </div>

        <button
          type="submit"
          className="h-11 px-6 rounded-xl bg-[#155b4b] hover:bg-[#104b3e] disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer active:scale-98"
          disabled={!selectedLines.length}
        >
          Record return for {selectedLines.length || 'selected'} item{selectedLines.length === 1 ? '' : 's'}
        </button>
      </form>

      {message && (
        <p className="p-3.5 rounded-xl bg-[#eaf3e7] text-[#155b4b] text-xs sm:text-sm font-medium mb-6" role="status">
          {message}
        </p>
      )}

      <div className="w-full overflow-x-auto rounded-2xl border border-[#e2e6df] bg-white shadow-panel">
        <table className="w-full text-left text-xs sm:text-sm min-w-[700px]">
          <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">Supplier</th>
              <th className="px-4 sm:px-6 py-3.5">Return Days</th>
              <th className="px-4 sm:px-6 py-3.5">Items Sent Back</th>
              <th className="px-4 sm:px-6 py-3.5">Total Amount</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0eb]">
            {returnGroups.length ? returnGroups.map((group) => {
              const supplierOpen = openSupplier === group.key
              return <Fragment key={group.key}>
                <tr className="hover:bg-[#f8faf7]">
                  <td className="px-4 sm:px-6 py-4 font-bold text-[#173b32]">{group.name}</td>
                  <td className="px-4 sm:px-6 py-4 text-[#718078]">{group.days.length} day{group.days.length === 1 ? '' : 's'}</td>
                  <td className="px-4 sm:px-6 py-4 font-bold">{group.quantity}</td>
                  <td className="px-4 sm:px-6 py-4 text-[#155b4b] font-bold">Rs. {group.Math.round(amount).toLocaleString()}</td>
                  <td className="px-4 sm:px-6 py-4 text-right">
                    <button type="button" aria-expanded={supplierOpen} aria-label={`View returns for ${group.name}`} onClick={() => { setOpenSupplier(supplierOpen ? '' : group.key); setOpenDay('') }} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe4dc] px-3 py-1.5 text-xs font-bold text-[#155b4b] hover:bg-[#eaf3e7] cursor-pointer">
                      {supplierOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} View
                    </button>
                  </td>
                </tr>
                {supplierOpen && group.days.map((day) => {
                  const dayOpen = openDay === day.key
                  return <Fragment key={day.key}>
                    <tr className="bg-[#f7faf5]">
                      <td className="px-4 sm:px-6 py-3 pl-8 sm:pl-12 font-semibold text-[#173b32]">{day.date}</td>
                      <td className="px-4 sm:px-6 py-3 text-[#718078]">{day.entries.length} item{day.entries.length === 1 ? '' : 's'}</td>
                      <td className="px-4 sm:px-6 py-3 font-bold">{day.quantity}</td>
                      <td className="px-4 sm:px-6 py-3 text-[#155b4b] font-bold">Rs. {day.Math.round(amount).toLocaleString()}</td>
                      <td className="px-4 sm:px-6 py-3 text-right">
                        <button type="button" aria-expanded={dayOpen} aria-label={`View items returned on ${day.date}`} onClick={() => setOpenDay(dayOpen ? '' : day.key)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe4dc] px-3 py-1.5 text-xs font-bold text-[#155b4b] hover:bg-[#eaf3e7] cursor-pointer">
                          {dayOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} View
                        </button>
                      </td>
                    </tr>
                    {dayOpen && <tr>
                      <td colSpan="5" className="px-4 sm:px-6 py-4">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="text-[#718078] uppercase text-[11px] font-bold tracking-wider">
                            <tr>
                              <th className="py-2 pr-4">Item</th>
                              <th className="py-2 pr-4">Receiving Batch</th>
                              <th className="py-2 pr-4">Qty</th>
                              <th className="py-2 pr-4">Amount</th>
                              <th className="py-2">Reason</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#edf0eb]">
                            {day.entries.map((entry) => (
                              <tr key={entry.id}>
                                <td className="py-2.5 pr-4 font-semibold text-[#12332d]">{entry.itemName}{entry.code ? ` · ${entry.code}` : ''}</td>
                                <td className="py-2.5 pr-4 font-bold text-[#173b32]">{entry.batchNumber || receivingLabel(purchases.find((entry2) => entry2.id === entry.purchaseId)) || '—'}</td>
                                <td className="py-2.5 pr-4 font-bold">{entry.quantity}</td>
                                <td className="py-2.5 pr-4 text-[#155b4b] font-bold">Rs. {Math.round(Number(entry.amount || 0)).toLocaleString()}</td>
                                <td className="py-2.5 text-[#718078]">{entry.reason || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>}
                  </Fragment>
                })}
              </Fragment>
            }) : (
              <tr>
                <td colSpan="5" className="px-4 sm:px-6 py-8 text-center text-[#718078]">
                  No supplier returns recorded.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {returnBill && <div className="fixed inset-0 z-[1000] grid place-items-center bg-black/40 p-4"><div id="supplier-return-bill" className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <style>{`@media print { @page { size: A4 portrait; margin: 10mm; } body * { visibility: hidden !important; } #supplier-return-bill, #supplier-return-bill * { visibility: visible !important; } #supplier-return-bill { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; max-width: none !important; max-height: none !important; overflow: visible !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; } #supplier-return-bill .print-controls { display: none !important; } }`}</style>
        <div className="print-controls mb-4 flex justify-end gap-2"><button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-[#155b4b] px-4 py-2 text-sm font-semibold text-white"><Printer size={16} /> Print return bill</button><button type="button" onClick={() => setReturnBill(null)} className="rounded-lg border px-4 py-2 text-sm">Close</button></div>
        <header className="border-b-2 border-[#173b32] pb-3 text-center"><h2 className="text-xl font-bold text-[#173b32]">SUPPLIER RETURN BILL</h2><p className="mt-1 text-xs text-[#718078]">Goods returned to supplier</p></header>
        <div className="my-4 grid grid-cols-2 gap-3 text-sm"><p><span className="block text-xs text-[#718078]">Return bill no.</span><strong>{returnBill.returnNumber || returnBill.id}</strong></p><p><span className="block text-xs text-[#718078]">Date</span><strong>{returnBill.date}</strong></p><p><span className="block text-xs text-[#718078]">Supplier</span><strong>{suppliers.find((entry) => entry.id === returnBill.supplierId)?.name || 'Supplier'}</strong></p></div>
        <table className="w-full border-collapse text-left text-sm"><thead><tr className="bg-[#f7faf5]"><th className="border p-2">Item / article</th><th className="border p-2">Receiving batch</th><th className="border p-2">Quantity</th><th className="border p-2">Cost per unit</th><th className="border p-2">Return amount</th></tr></thead><tbody>{(returnBill.items || [returnBill]).map((entry) => <tr key={entry.id}><td className="border p-2">{entry.itemName}{entry.code ? ` · ${entry.code}` : ''}</td><td className="border p-2">{entry.batchNumber || '—'}</td><td className="border p-2">{entry.quantity}</td><td className="border p-2">Rs. {Math.round(Number(entry.quantity ? entry.amount / entry.quantity : 0)).toLocaleString()}</td><td className="border p-2">Rs. {Math.round(Number(entry.amount || 0)).toLocaleString()}</td></tr>)}</tbody><tfoot><tr><td colSpan="4" className="border p-2 text-right font-bold">Total supplier khata credit</td><td className="border p-2 font-bold">Rs. {Math.round(Number(returnBill.totalAmount ?? returnBill.amount ?? 0)).toLocaleString()}</td></tr></tfoot></table>
        <p className="mt-4 text-sm"><strong>Reason:</strong> {returnBill.reason || '—'}</p><footer className="mt-16 grid grid-cols-2 gap-12 text-xs"><div className="border-t pt-2">Authorized signature</div><div className="border-t pt-2">Supplier signature</div></footer>
      </div></div>}
    </main>
  )
}

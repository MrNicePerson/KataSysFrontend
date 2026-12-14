import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'
import FormDialog from '../../components/FormDialog/FormDialog.jsx'
// The same cheque editor Receive stock uses, so an advance is written down the way a
// delivery's payment is, and the Cheque Register sees one kind of record.
import { ChequeDetails, chequeError, totalChequeAmount } from '../../components/NewDeliveryModal/NewDeliveryModal.jsx'

const money = (value) => `Rs. ${Math.round(Number(value || 0)).toLocaleString()}`
const number = (value) => Number(value || 0)
// The same details Receive stock asks for. An order that carries less would build a stock
// product with no season, no brand or no Tan length on the day the goods arrive.
const blankRow = () => ({
  key: crypto.randomUUID(), mode: 'new', productId: '', productName: '', code: '',
  orderedQty: '', unitPrice: '', productType: 'suit', brandName: '', season: 'Summer', salePrice: '',
  tanType: '', metersPerTan: '',
})

// Receive stock never asks what a thing is counted in: a Tan is counted in Tan and a suit in
// suits. The order follows the same rule rather than asking again and defaulting a suit to
// Thaan, which was never right.
const unitFor = (row) => row.productType === 'tan' ? 'Tan' : 'suits'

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

// A delivery names a suit after its brand, falling back to the article number, and names a
// Tan after its Tan name. The order follows exactly that, so the same goods ordered here and
// received directly end up as one product rather than two.
export function draftName(draft, products = []) {
  if (draft.mode === 'existing') return products.find((entry) => entry.id === draft.productId)?.name || ''
  if (draft.productType === 'tan') return String(draft.productName || '').trim()
  return String(draft.brandName || '').trim() || String(draft.code || '').trim()
}

// What stops an item joining the order, or '' when nothing does. Kept out of the component
// so the rules can be read and tested on their own.
export function draftProblem(draft, products = []) {
  const name = draftName(draft, products)
  if (!name) {
    if (draft.mode === 'existing') return 'Choose an item from stock.'
    return draft.productType === 'tan' ? 'Enter the Tan name.' : 'Enter the article number, or a brand name.'
  }
  if (!(number(draft.orderedQty) > 0)) return 'Enter how many are being ordered.'
  // Receiving refuses a Tan without these, so it is stopped here rather than at the moment
  // the goods are standing in the shop.
  if (draft.productType === 'tan') {
    if (!String(draft.tanType || '').trim()) return 'Choose the Tan type.'
    if (!(number(draft.metersPerTan) > 0)) return 'Enter how many meters are in one Tan.'
  }
  return ''
}

// Narrowing the list is a plain function so the rules can be checked on their own. An empty
// filter means "everything", and the search looks at the order number, the bilty and the
// item names, because those are what a shopkeeper remembers an order by.
export function filterOrders(orders = [], { supplierId = '', status = '', search = '' } = {}) {
  const terms = String(search).trim().toLowerCase().split(' ').filter(Boolean)
  return orders.filter((order) => {
    if (supplierId && String(order.supplierId) !== String(supplierId)) return false
    if (status && (order.status || 'ordered') !== status) return false
    if (!terms.length) return true
    const haystack = [order.orderNumber, order.biltyNumber, order.supplier, order.note,
      ...(order.items || []).map((item) => `${item.productName || ''} ${item.code || ''}`)]
      .join(' ').toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

export default function PurchaseOrders({ suppliers = [], products = [], orders = [], banks = [], tanTypes = [], onCreate, onReceive, onUpdate, onDelete, onAddTanType }) {
  const [supplierId, setSupplierId] = useState('')
  const [expectedDate, setExpectedDate] = useState('')
  const [biltyNumber, setBiltyNumber] = useState('')
  const [note, setNote] = useState('')
  // The order is built the way a delivery is: one item is typed on the left and joins the
  // list on the right, so what has been put on the order is always readable in one place.
  const [rows, setRows] = useState([])
  const [draft, setDraft] = useState(blankRow())
  const [advance, setAdvance] = useState({ cash: '', bank: '' })
  // The cheque part is whatever the cheques add up to, never a figure typed beside them, so
  // the two can never disagree.
  const [cheques, setCheques] = useState([])
  const [bankDetails, setBankDetails] = useState({ bankAccountId: '', bankName: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [openOrder, setOpenOrder] = useState('')
  const [filters, setFilters] = useState({ supplierId: '', status: '', search: '' })
  const [addingTanType, setAddingTanType] = useState(false)
  const [itemMessage, setItemMessage] = useState('')
  const [arrivals, setArrivals] = useState({})
  const [arrivalNote, setArrivalNote] = useState({ biltyNumber: '', note: '' })

  const supplierProducts = products.filter((entry) => !supplierId || !entry.supplierId || entry.supplierId === supplierId)
  const total = orderTotal(rows)
  const chequeTotal = totalChequeAmount(cheques)
  const advanceTotal = number(advance.cash) + number(advance.bank) + chequeTotal
  const visibleOrders = filterOrders(orders, filters)

  const rowName = (row) => draftName(row, products)

  const updateDraft = (changes) => setDraft((current) => ({ ...current, ...changes }))

  // A Tan type added here is the same record Receive stock adds, so both screens keep
  // offering one list and the names never drift apart.
  const saveTanType = async ({ name }) => {
    const saved = await onAddTanType?.(String(name || '').trim())
    if (!saved?.name) throw new Error('Could not save the Tan type.')
    updateDraft({ tanType: saved.name })
    setAddingTanType(false)
  }

  const addDraft = () => {
    // The answer belongs beside the button that was pressed. It used to be written at the
    // foot of the form, where it was out of sight and looked like a success note, so a
    // refused item read as a button that did nothing.
    const problem = draftProblem(draft, products)
    setItemMessage(problem)
    if (problem) return
    setRows((current) => [...current, draft])
    setDraft(blankRow())
    setMessage('')
  }

  const resetForm = () => {
    setRows([]); setDraft(blankRow()); setExpectedDate(''); setBiltyNumber(''); setNote('')
    setItemMessage('')
    setAdvance({ cash: '', bank: '' })
    setCheques([])
    setBankDetails({ bankAccountId: '', bankName: '' })
  }

  const submitOrder = async (event) => {
    event.preventDefault()
    setMessage('')
    const items = rows.filter((row) => number(row.orderedQty) > 0).map((row) => {
      const picked = row.mode === 'existing' ? products.find((entry) => entry.id === row.productId) : null
      return {
        productId: picked?.id || undefined,
        productName: rowName(row),
        code: picked?.code || row.code.trim(),
        unit: unitFor(row),
        orderedQty: number(row.orderedQty),
        unitPrice: number(row.unitPrice),
        salePrice: number(row.salePrice) || picked?.salePrice,
        brandName: row.brandName.trim() || picked?.brandName,
        season: row.season.trim() || picked?.season,
        productType: row.productType,
        ...(row.productType === 'tan' ? { tanType: row.tanType.trim(), metersPerTan: number(row.metersPerTan) } : {}),
      }
    })
    if (!supplierId) return setMessage('Choose the supplier this order goes to.')
    // A half-typed item is easy to miss under the Add button, and placing the order without
    // it would lose it silently.
    if (rowName(draft) || number(draft.orderedQty) > 0) return setMessage('Press "Add item to order" for the item you have typed, or clear it.')
    if (!items.length) return setMessage('Add at least one item with a quantity.')
    if (items.some((item) => !item.productName)) return setMessage('Every line needs an item name, or pick one from stock.')
    if (advanceTotal > total) return setMessage('The advance cannot be more than the value of the order.')
    // Each cheque is checked the same way a delivery's cheques are, and the register refuses
    // two cheques of the same bank and number in one payment.
    for (const [index, entry] of cheques.entries()) {
      const problem = chequeError(entry)
      if (problem) return setMessage(`Cheque ${index + 1}: ${problem}`)
    }
    const duplicates = new Set(cheques.map((entry) => `${entry.bank.trim().toLowerCase()}|${entry.number.trim().toLowerCase()}`))
    if (duplicates.size !== cheques.length) return setMessage('Two cheques have the same number and bank.')
    if (number(advance.bank) > 0 && !bankDetails.bankName.trim()) return setMessage('Choose the bank account the advance goes from.')

    setBusy(true)
    try {
      const saved = await onCreate({
        supplierId, items, expectedDate, biltyNumber: biltyNumber.trim(), note: note.trim(),
        ...(advanceTotal > 0 ? {
          advance: {
            cash: number(advance.cash), bank: number(advance.bank), cheque: chequeTotal,
            ...(chequeTotal > 0 ? {
              cheques: cheques.map((entry) => ({
                number: entry.number.trim(), bank: entry.bank.trim(), amount: number(entry.amount),
                issued: entry.issued, expectedClearanceDate: entry.expectedClearanceDate || '',
              })),
            } : {}),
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="space-y-3">
          <h3 className="text-xs sm:text-sm font-semibold text-[#173b32]">Item details</h3>
          {[draft].map((row) => (
            <div key={row.key} className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#edf0eb] p-3">
              <div className="sm:col-span-2 grid grid-cols-2 gap-1 rounded-xl border border-[#dfe4dc] bg-white p-1" role="group" aria-label="Kind of stock">
                {['suit', 'tan'].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={row.productType === kind}
                    onClick={() => updateDraft({ productType: kind })}
                    className={`h-9 rounded-lg text-xs font-bold capitalize cursor-pointer ${row.productType === kind ? 'bg-[#e8f2e3] text-[#155b4b]' : 'text-[#718078] hover:bg-[#f6f8f1]'}`}
                  >
                    {kind === 'tan' ? 'Tan' : 'Suit'}
                  </button>
                ))}
              </div>
              {/* A delivery shows the batch number here and never asks for an item name: a
                  suit is named after its brand, or its article number. The order says the
                  same thing in the same place, except that the batch is not known until the
                  goods are actually received. */}
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Batch number (automatic)
                <input readOnly value="" aria-label="Batch number" placeholder="Given when the goods arrive" className="h-10 px-3 rounded-lg border border-[#dfe4dc] bg-[#f7faf5] text-sm text-[#173b32]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Existing product (optional)
                <select value={row.mode === 'existing' ? row.productId : ''} onChange={(event) => updateDraft({ mode: event.target.value ? 'existing' : 'new', productId: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]">
                  <option value="">Create a new stock product</option>
                  {supplierProducts.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}{entry.code ? ` · ${entry.code}` : ''}</option>)}
                </select>
              </label>
              {row.productType === 'tan' && (
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078] sm:col-span-2">
                  Tan name
                  <input value={row.productName} onChange={(event) => updateDraft({ productName: event.target.value })} placeholder="e.g. Premium Cotton" aria-label="Tan name" disabled={row.mode === 'existing'} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32] disabled:bg-[#f7faf5]" />
                </label>
              )}
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Article / design number
                <input value={row.code} onChange={(event) => updateDraft({ code: event.target.value })} disabled={row.mode === 'existing'} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32] disabled:bg-[#f7faf5]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Brand name (optional)
                <input value={row.brandName} onChange={(event) => updateDraft({ brandName: event.target.value })} placeholder="e.g. Lawn Suit" className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                Season
                <select value={row.season} onChange={(event) => updateDraft({ season: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]">
                  <option value="Summer">Summer</option>
                  <option value="Winter">Winter</option>
                </select>
              </label>
              {row.productType === 'tan' && <>
                {/* Chosen from the saved list, never typed, so the same Tan carries the same
                    type name here as it does when the goods are received. */}
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                  Tan type
                  <div className="flex items-center gap-2">
                    <select value={row.tanType} onChange={(event) => updateDraft({ tanType: event.target.value })} className="h-10 w-full px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]">
                      <option value="">Choose type</option>
                      {tanTypes.map((entry) => <option key={entry.id || entry.name} value={entry.name || entry}>{entry.name || entry}</option>)}
                    </select>
                    {onAddTanType && <button type="button" onClick={() => setAddingTanType(true)} className="h-10 shrink-0 rounded-lg border border-[#155b4b] px-3 text-[11px] font-bold text-[#155b4b] hover:bg-[#eaf3e7] cursor-pointer">+ Add type</button>}
                  </div>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                  Meters per Tan
                  <input type="number" min="0" step="0.01" value={row.metersPerTan} onChange={(event) => updateDraft({ metersPerTan: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
                </label>
              </>}
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                {row.productType === 'tan' ? 'Quantity (Tan)' : 'Qty (suits)'}
                <input type="number" min="0" step="1" value={row.orderedQty} onChange={(event) => updateDraft({ orderedQty: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                {row.productType === 'tan' ? 'Buy price per Tan' : 'Cost per suit'}
                <input type="number" min="0" step="0.01" value={row.unitPrice} onChange={(event) => updateDraft({ unitPrice: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
                <span className="text-[11px] font-bold text-[#155b4b]">{money(rowTotal(row))}</span>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
                {row.productType === 'tan' ? 'Sale price per Tan' : 'Sale price'}
                <input type="number" min="0" step="0.01" value={row.salePrice} onChange={(event) => updateDraft({ salePrice: event.target.value })} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
                {row.productType === 'tan' && number(row.metersPerTan) > 0 && (
                  <span className="text-[11px] text-[#718078]">
                    Rs. {(number(row.unitPrice) / number(row.metersPerTan)).toFixed(2)} buy · Rs. {(number(row.salePrice) / number(row.metersPerTan)).toFixed(2)} sale per meter
                  </span>
                )}
              </label>
            </div>
          ))}
          {itemMessage && <p role="alert" className="rounded-xl border border-[#f0d9b5] bg-[#fdf3e3] px-3 py-2.5 text-xs font-semibold text-[#8a5a12]">{itemMessage}</p>}
          <button type="button" onClick={addDraft} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#155b4b] px-3 py-3 text-xs font-bold text-white hover:bg-[#104b3e] cursor-pointer active:scale-98">
            <Plus size={14} /> Add item to order
          </button>
        </section>

        <aside aria-label="Items on this order" className="min-w-0 h-fit rounded-2xl border border-[#e2e6df] bg-[#f7faf5] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 border-b border-[#edf0eb] pb-3 mb-3">
            <h3 className="text-sm sm:text-base font-bold text-[#173b32]">Items on this order</h3>
            <span role="status" className="rounded-md bg-[#e8f2e3] px-2.5 py-0.5 text-xs font-semibold text-[#557250]">
              {rows.length} {rows.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-xs sm:text-sm text-[#718078]">As you add items, they will appear here.</p>
          ) : (
            <ul className="space-y-3">
              {rows.map((row) => (
                <li key={row.key} className="rounded-xl border border-[#edf0eb] bg-white p-3 text-xs sm:text-sm text-[#12332d]">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words font-bold">{rowName(row) || 'Item'}
                      <small className="block text-[11px] font-normal text-[#718078]">
                        {[row.code.trim(), row.brandName.trim(), row.season.trim()].filter(Boolean).join(' · ') || 'No article code'}
                      </small>
                      {row.productType === 'tan' && <small className="block text-[11px] font-normal text-[#8a5a12]">
                        Tan · {row.tanType.trim() || 'type missing'} · {number(row.metersPerTan)} m per Tan
                      </small>}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${rowName(row) || 'item'}`}
                      onClick={() => setRows((current) => current.filter((entry) => entry.key !== row.key))}
                      className="shrink-0 rounded-md p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-2">
                    <div><dt className="text-[11px] text-[#718078]">Quantity</dt><dd className="font-semibold">{number(row.orderedQty)} {unitFor(row)}</dd></div>
                    <div><dt className="text-[11px] text-[#718078]">Rate</dt><dd className="font-semibold tabular-nums">{money(row.unitPrice)}</dd></div>
                    <div className="text-right"><dt className="text-[11px] text-[#718078]">Total</dt><dd className="font-bold tabular-nums text-[#155b4b]">{money(rowTotal(row))}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
          <dl className="mt-4 space-y-1.5 border-t border-[#edf0eb] pt-3 text-xs sm:text-sm">
            <div className="flex justify-between"><dt className="text-[#52645c]">Order value</dt><dd className="font-bold tabular-nums text-[#173b32]">{money(total)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#52645c]">Advance paid now</dt><dd className="font-semibold tabular-nums text-[#173b32]">{money(advanceTotal)}</dd></div>
            <div className="flex justify-between border-t border-[#edf0eb] pt-1.5"><dt className="font-bold text-[#155b4b]">Due when the goods arrive</dt><dd className="font-bold tabular-nums text-[#155b4b]">{money(Math.max(0, total - advanceTotal))}</dd></div>
          </dl>
        </aside>
        </div>

        <section className="space-y-3 rounded-xl border border-[#edf0eb] p-4">
          <h3 className="text-xs sm:text-sm font-semibold text-[#173b32]">Advance paid now (optional)</h3>
          <p className="text-[11px] text-[#718078]">Leave these empty if nothing is paid yet. Cash leaves the drawer today; a cheque sits in the register until it clears.</p>
          <p className="text-[11px] text-[#718078]">Part of it may be cash, part by bank and part in cheques; fill in whichever apply.</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {['cash', 'bank'].map((kind) => (
              <label key={kind} className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078] capitalize">
                {kind}
                <input type="number" min="0" step="0.01" value={advance[kind]} aria-label={`Advance ${kind}`} onChange={(event) => setAdvance((current) => ({ ...current, [kind]: event.target.value }))} className="h-10 px-3 rounded-lg border border-[#dfe4dc] text-sm text-[#173b32]" />
              </label>
            ))}
            {/* Read only: it is the cheques below, added up. Typing it separately is how the
                two used to end up disagreeing. */}
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#718078]">
              Cheque
              <input type="text" readOnly aria-label="Advance cheque" value={money(chequeTotal)} className="h-10 px-3 rounded-lg border border-[#dfe4dc] bg-[#f7faf5] text-sm font-semibold text-[#173b32]" />
              <span className="text-[11px] font-normal text-[#718078]">{cheques.length} {cheques.length === 1 ? 'cheque' : 'cheques'} below</span>
            </label>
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
          <ChequeDetails cheques={cheques} onChange={setCheques} />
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

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-sm font-semibold text-[#173b32]">Search
          <input
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
            placeholder="Order number, bilty or item"
            className="h-11 rounded-xl border border-[#dfe4dc] bg-white px-3 font-normal text-[#173b32] focus:outline-none focus:ring-2 focus:ring-[#155b4b]"
          />
        </label>
        <label className="flex w-full max-w-xs flex-col gap-1 text-sm font-semibold text-[#173b32]">Filter by supplier
          <select
            value={filters.supplierId}
            onChange={(event) => setFilters((current) => ({ ...current, supplierId: event.target.value }))}
            className="h-11 rounded-xl border border-[#dfe4dc] bg-white px-3 font-normal text-[#173b32] focus:outline-none focus:ring-2 focus:ring-[#155b4b]"
          >
            <option value="">All suppliers</option>
            {suppliers.map((supplier) => <option key={supplier.id} value={String(supplier.id)}>{supplier.name}</option>)}
          </select>
        </label>
        <label className="flex w-full max-w-[220px] flex-col gap-1 text-sm font-semibold text-[#173b32]">Status
          <select
            value={filters.status}
            onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}
            className="h-11 rounded-xl border border-[#dfe4dc] bg-white px-3 font-normal text-[#173b32] focus:outline-none focus:ring-2 focus:ring-[#155b4b]"
          >
            <option value="">Every status</option>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <span className="pb-3 text-sm text-[#718078]" aria-live="polite">{visibleOrders.length} of {orders.length} orders</span>
      </div>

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
            {visibleOrders.length ? visibleOrders.map((order) => {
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
              <tr><td colSpan="7" className="px-4 sm:px-6 py-8 text-center text-[#718078]">{orders.length ? 'No orders match these filters.' : 'No purchase orders yet.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {addingTanType && (
        <FormDialog
          title="Add Tan type"
          fields={[{ name: 'name', label: 'Tan type name', required: true }]}
          onClose={() => setAddingTanType(false)}
          onSave={saveTanType}
        />
      )}
    </main>
  )
}

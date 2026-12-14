import { useEffect, useMemo, useRef, useState } from 'react'
import StockStats from '../../components/StockStats/StockStats.jsx'
import StockTools from '../../components/StockTools/StockTools.jsx'
import StockTable from '../../components/StockTable/StockTable.jsx'
import { useKeyboardScope } from '../../keyboard/useKeyboardScope.js'
import { localDateString } from '../../data/businessLogic.js'
import { productEditToken } from '../../data/stockEditToken.js'
import { stockValuation } from '../../data/stockValuation.js'
import { formatDmyDate } from '../../data/dateDmy.js'
import { createStockAuditWorkbook } from '../../data/stockAuditWorkbook.js'

function exportStockAudit(products, valuation) {
  const date = localDateString()
  const blob = createStockAuditWorkbook(products, valuation, formatDmyDate(date))
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `stock-audit-${date}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

const hasTanLabel = (product) => /(^|[\s_-])tan($|[\s_-])/i.test([product.article, product.code, product.name].filter(Boolean).join(' '))
const stockSearchText = (product) => [product.article, product.code, product.name, product.supplier, product.batch, product.isTan ? 'tan' : product.productType, product.tanType, product.metersPerTan].join(' ').toLowerCase()

export default function StockProducts({ products: records = [], suppliers = [], onReceiveStock, onSaveAudit, onAddDefectiveStock, onUpdateProduct, onDeleteProduct }) {
  const [query, setQuery] = useState('')
  const [reviewQuery, setReviewQuery] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [counts, setCounts] = useState({})
  const [reviewError, setReviewError] = useState('')
  const [reviewSaving, setReviewSaving] = useState(false)
  const [reviewPeriod, setReviewPeriod] = useState('monthly')
  const [reviewStockFilter, setReviewStockFilter] = useState('all')
  const [reviewDate, setReviewDate] = useState(localDateString())
  const [editingProduct, setEditingProduct] = useState(null)
  const [editValues, setEditValues] = useState({})
  const [editError, setEditError] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [defectOpen, setDefectOpen] = useState(false)
  const [defectForm, setDefectForm] = useState({ productId: '', article: '', brandName: '', batchNumber: '', quantity: '1', averageCost: '', reason: '' })
  const [defectError, setDefectError] = useState('')
  const [defectSaving, setDefectSaving] = useState(false)
  const reviewOpenerRef = useRef(null)
  const reviewKeyboard = useKeyboardScope({ onEscape: () => { if (!reviewSaving) closeReview() }, trapFocus: true })
  const editKeyboard = useKeyboardScope({ onEscape: () => { if (!editSaving) setEditingProduct(null) }, trapFocus: true })
  const defectKeyboard = useKeyboardScope({ onEscape: () => { if (!defectSaving) setDefectOpen(false) }, trapFocus: true })
  const products = useMemo(() => records.map((p) => ({ ...p, isTan: p.productType === 'tan' || (p.productType !== 'suit' && ((p.tanType && Number(p.metersPerTan) > 0) || hasTanLabel(p))), colour: p.shade || '', supplier: suppliers.find((s) => s.id === p.supplierId)?.name || '-', batch: p.batchNumber || '-', available: String(Math.max(0, Number(p.stockQuantity || 0) - Number(p.reservedQuantity || 0))), defective: String(p.defectiveQuantity || 0), cost: `Rs. ${Math.round(Number(p.averageCost || 0)).toLocaleString()}`, tone: 'blue' })), [records, suppliers])
  const activeProducts = products.filter((product) => product.active !== false)
  const total = (key) => activeProducts.reduce((sum, p) => sum + Number(p[key] || 0), 0)
  const valuation = stockValuation(activeProducts.map((product) => product.isTan && product.productType !== 'tan' ? { ...product, productType: 'tan' } : product))
  const stats = [['Available whole units', total('available').toLocaleString(), 'On hand minus reserved for held orders; defective / quarantined units are separate'], ['Defective / quarantine', total('defectiveQuantity').toLocaleString()], ['Stock value (available)', `Rs. ${Math.round(valuation.sellingValue).toLocaleString()}`, 'Available units at current selling prices', valuation.excludedProducts.length ? <><span>Partial total: some available stock is excluded.</span><ul className="mt-1 list-disc pl-4">{valuation.excludedProducts.map((product, index) => <li key={product.id || index}>{product.name} · {product.batch}: {product.reasons.join(', ')}</li>)}</ul></> : null], ['Purchase cost (available)', `Rs. ${Math.round(valuation.purchaseCost).toLocaleString()}`, 'Purchase cost of available stock only']]
  const filtered = activeProducts.filter((product) => stockSearchText(product).includes(query.trim().toLowerCase()))
  const articleSuggestions = [...new Set(activeProducts.flatMap((product) => [product.article, product.code, product.name, product.supplier, product.tanType, product.isTan ? 'Tan' : ''].filter(Boolean)))].filter((value) => value.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 12)
  const reviewProducts = products.filter((product) => {
    const matchesSearch = stockSearchText(product).includes(reviewQuery.trim().toLowerCase())
    const matchesAvailability = reviewStockFilter === 'all' || (reviewStockFilter === 'in-stock' ? Number(product.available) > 0 : Number(product.available) <= 0)
    return matchesSearch && matchesAvailability
  })

  const openEdit = (product) => {
    setEditingProduct(product)
    setEditValues({ productType: product.isTan ? 'tan' : 'suit', tanType: product.tanType || '', metersPerTan: String(product.metersPerTan ?? ''), buyPricePerMeter: String(product.buyPricePerMeter ?? (product.isTan && Number(product.metersPerTan) > 0 ? Number(product.averageCost || 0) / Number(product.metersPerTan) : '')), salePricePerMeter: String(product.salePricePerMeter ?? (product.isTan && Number(product.metersPerTan) > 0 ? Number(product.salePrice || 0) / Number(product.metersPerTan) : '')), name: product.name || '', code: product.article || product.code || '', season: product.season || '', brandName: product.brandName || '', stockQuantity: String(product.stockQuantity ?? 0), averageCost: String(product.averageCost ?? 0), salePrice: String(product.salePrice ?? 0) })
    setEditError('')
  }
  const saveProduct = async (event) => {
    event.preventDefault()
    setEditSaving(true)
    setEditError('')
    try {
      const tanLength = Number(editValues.metersPerTan)
      const buyRate = Number(editValues.buyPricePerMeter)
      const saleRate = Number(editValues.salePricePerMeter)
      if (editValues.productType === 'tan' && (!(tanLength > 0) || !Number.isFinite(tanLength))) throw new Error('Enter valid meters per Tan.')
      if (editValues.productType === 'tan' && (!Number.isFinite(buyRate) || buyRate < 0 || !Number.isFinite(saleRate) || saleRate < 0)) throw new Error('Enter valid buy and sale prices per meter.')
      const changes = editValues.productType === 'tan'
        ? { ...editValues, metersPerTan: tanLength, buyPricePerMeter: buyRate, salePricePerMeter: saleRate, averageCost: buyRate * tanLength, salePrice: saleRate * tanLength }
        : { ...editValues, productType: 'suit', tanType: '', metersPerTan: null, buyPricePerMeter: null, salePricePerMeter: null }
      const saved = await onUpdateProduct(editingProduct.id, { ...changes, expectedProductToken: productEditToken(editingProduct), expectedStockQuantity: editingProduct.stockQuantity ?? 0 })
      if (!saved) throw new Error('Could not save stock changes.')
      setEditingProduct(null)
    } catch (error) { setEditError(error.message || 'Could not save stock changes.') }
    finally { setEditSaving(false) }
  }
  const deleteProduct = async () => {
    if (!window.confirm(`Archive ${editingProduct.name} from active stock? Its ${Number(editingProduct.stockQuantity || 0)} on-hand units will no longer count as available or be used in new sales. Purchase history will be preserved.`)) return
    setEditSaving(true)
    setEditError('')
    try {
      const saved = await onDeleteProduct(editingProduct.id)
      if (!saved) throw new Error('Could not remove this product.')
      setEditingProduct(null)
    } catch (error) { setEditError(error.message || 'Could not remove this product.') }
    finally { setEditSaving(false) }
  }
  const deleteListedProduct = async (product) => {
    if (!window.confirm(`Archive ${product.article || product.code || product.name} from active stock? Its ${Number(product.stockQuantity || 0)} on-hand units will no longer count as available or be used in new sales. Purchase history will be preserved.`)) return
    try {
      const saved = await onDeleteProduct(product.id)
      if (!saved) window.alert('Could not remove this product.')
    } catch (error) { window.alert(error.message || 'Could not remove this product.') }
  }

  const saveDefectiveStock = async (event) => {
    event.preventDefault()
    if (!onAddDefectiveStock) return
    const quantity = Number(defectForm.quantity)
    if (!Number.isInteger(quantity) || quantity < 1) { setDefectError('Enter a positive whole number of defective suits.'); return }
    const averageCost = defectForm.averageCost.trim() ? Number(defectForm.averageCost) : 0
    if (!Number.isFinite(averageCost) || averageCost < 0) { setDefectError('Enter a valid purchase cost or leave it blank if unknown.'); return }
    setDefectSaving(true); setDefectError('')
    try {
      const saved = await onAddDefectiveStock({
        ...(defectForm.productId ? { productId: defectForm.productId } : {
          article: defectForm.article.trim(), brandName: defectForm.brandName.trim(),
          batchNumber: defectForm.batchNumber.trim(), averageCost,
        }),
        quantity, reason: defectForm.reason.trim(),
      })
      if (!saved) throw new Error('Could not add defective stock. Please try again.')
      setDefectOpen(false)
      setDefectForm({ productId: '', article: '', brandName: '', batchNumber: '', quantity: '1', averageCost: '', reason: '' })
    } catch (error) { setDefectError(error.message || 'Could not add defective stock.') }
    finally { setDefectSaving(false) }
  }

  const closeReview = () => {
    setReviewOpen(false)
    requestAnimationFrame(() => { if (reviewOpenerRef.current?.isConnected) reviewOpenerRef.current.focus() })
  }

  const openReview = (event) => {
    reviewOpenerRef.current = event?.currentTarget || null
    setCounts(Object.fromEntries(products.map((product) => [product.id, String(Math.max(0, Number(product.stockQuantity || 0) - Number(product.reservedQuantity || 0)))])))
    setReviewPeriod('monthly')
    setReviewStockFilter('all')
    setReviewQuery('')
    setReviewDate(localDateString())
    setReviewError('')
    setReviewOpen(true)
  }

  useEffect(() => {
    if (reviewOpen) reviewKeyboard.ref.current?.querySelector('input')?.focus()
  }, [reviewOpen])

  const saveReview = async (event) => {
    event.preventDefault()
    const invalid = products.find((product) => !/^\d+$/.test(counts[product.id] ?? ''))
    if (invalid) {
      setReviewStockFilter('all')
      setReviewError(`Enter a whole number for ${invalid.article || invalid.code || invalid.name}.`)
      return
    }
    setReviewSaving(true)
    setReviewError('')
    try {
      if (!reviewDate) throw new Error('Choose the stock audit date.')
      if (!onSaveAudit) throw new Error('Stock audit saving is unavailable.')
      const saved = await onSaveAudit({
        period: reviewPeriod,
        date: reviewDate,
        items: products.map((product) => ({ productId: product.id, countedAvailable: Number(counts[product.id]) })),
      })
      if (!saved) throw new Error('Could not save the stock audit. Please try again.')
      closeReview()
    } catch (error) {
      setReviewError(error.message || 'Could not save the stock review.')
    } finally {
      setReviewSaving(false)
    }
  }

  return (
    <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 lg:py-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <div>
          <p className="text-[#70847b] text-xs sm:text-[13px] font-bold tracking-[3px] uppercase mb-1">
            YOUR WHOLESALE WORKSPACE
          </p>
          <h1 className="text-[#173b32] text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Stock &amp; products
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#718078]">
            Every suit, colour and batch in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        {onAddDefectiveStock && <button className="h-11 sm:h-12 px-5 rounded-xl border border-[#155b4b] bg-white text-[#155b4b] text-xs sm:text-sm font-semibold whitespace-nowrap" type="button" onClick={() => { setDefectError(''); setDefectOpen(true) }}>+ Add defective suits</button>}
        <button
          className="h-11 sm:h-12 px-5 rounded-xl bg-[#155b4b] hover:bg-[#104b3e] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer whitespace-nowrap active:scale-98"
          type="button"
          onClick={onReceiveStock}
        >
          + Receive stock
        </button>
        </div>
      </div>

      <StockStats stats={stats} />
      <StockTools query={query} onQueryChange={setQuery} onReview={openReview} onExport={() => exportStockAudit(activeProducts, valuation)} suggestions={articleSuggestions} />
      <StockTable products={filtered} onEdit={onUpdateProduct ? openEdit : undefined} onDelete={onDeleteProduct ? deleteListedProduct : undefined} />
      {defectOpen && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#203832]/50 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !defectSaving) setDefectOpen(false) }}>
        <form ref={defectKeyboard.ref} onKeyDown={defectKeyboard.onKeyDown} onSubmit={saveDefectiveStock} className="my-auto w-full max-w-xl space-y-4 rounded-2xl border border-[#e2e6df] bg-white p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="add-defective-title">
          <div><h2 id="add-defective-title" className="text-xl font-bold text-[#173b32]">Add defective suits</h2><p className="mt-1 text-sm text-[#718078]">These units go to defective / quarantine stock only and will not increase saleable quantity.</p></div>
          <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Link to an existing suit (optional)
            <select value={defectForm.productId} onChange={(event) => setDefectForm((form) => ({ ...form, productId: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] bg-white px-3 text-sm font-normal">
              <option value="">No product record / details unknown</option>
              {records.filter((product) => product.active !== false && product.productType !== 'tan').map((product) => <option key={product.id} value={product.id}>{product.article || product.code || product.name} · {product.name} · {product.batchNumber || 'No batch'}</option>)}
            </select>
          </label>
          {!defectForm.productId && <>
            <p className="rounded-lg bg-[#f7faf5] px-3 py-2 text-xs text-[#718078]">If you do not know the article, brand, batch, or cost, leave those fields blank. An unidentified defective suit record will be created automatically.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Article / suit name (optional)<input value={defectForm.article} onChange={(event) => setDefectForm((form) => ({ ...form, article: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 text-sm font-normal" /></label>
              <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Brand (optional)<input value={defectForm.brandName} onChange={(event) => setDefectForm((form) => ({ ...form, brandName: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 text-sm font-normal" /></label>
              <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Batch (optional)<input value={defectForm.batchNumber} onChange={(event) => setDefectForm((form) => ({ ...form, batchNumber: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 text-sm font-normal" /></label>
              <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Purchase cost per suit (optional)<input type="number" min="0" step="0.01" value={defectForm.averageCost} onChange={(event) => setDefectForm((form) => ({ ...form, averageCost: event.target.value }))} placeholder="Leave blank if unknown" className="h-11 rounded-xl border border-[#dfe4dc] px-3 text-sm font-normal" /></label>
            </div>
          </>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Quantity (suits)<input type="number" min="1" step="1" required value={defectForm.quantity} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setDefectForm((form) => ({ ...form, quantity: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 text-sm font-normal" /></label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Reason (optional)<input value={defectForm.reason} onChange={(event) => setDefectForm((form) => ({ ...form, reason: event.target.value }))} placeholder="e.g. torn or stained" className="h-11 rounded-xl border border-[#dfe4dc] px-3 text-sm font-normal" /></label>
          </div>
          {defectError && <p role="alert" className="text-sm text-red-700">{defectError}</p>}
          <div className="flex justify-end gap-2 border-t border-[#edf0eb] pt-4"><button type="button" disabled={defectSaving} onClick={() => setDefectOpen(false)} className="h-10 rounded-lg border border-[#dfe4dc] px-4 text-sm font-semibold">Cancel</button><button type="submit" disabled={defectSaving} className="h-10 rounded-lg bg-[#155b4b] px-5 text-sm font-semibold text-white disabled:opacity-50">{defectSaving ? 'Saving...' : 'Add defective stock'}</button></div>
        </form>
      </div>}
      {editingProduct && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#203832]/50 p-4">
        <form ref={editKeyboard.ref} onKeyDown={editKeyboard.onKeyDown} onSubmit={saveProduct} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4" role="dialog" aria-modal="true" aria-labelledby="edit-stock-title">
          <div><h2 id="edit-stock-title" className="text-xl font-bold text-[#173b32]">Edit stock</h2><p className="mt-1 text-sm text-[#718078]">{editingProduct.article || editingProduct.code || editingProduct.name} · {editingProduct.batchNumber || '—'}</p></div>
          <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Stock type<select value={editValues.productType} onChange={(event) => setEditValues((current) => ({ ...current, productType: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 font-normal"><option value="suit">Suit</option><option value="tan">Tan (fabric)</option></select></label>
          {[['code', 'Article / design'], ['name', 'Name'], ['brandName', 'Brand'], ['season', 'Season']].map(([field, label]) => <label key={field} className="flex flex-col gap-1 text-sm">{label}<input value={editValues[field]} onChange={(event) => setEditValues((current) => ({ ...current, [field]: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3" /></label>)}
          {editValues.productType === 'tan' && <>
            {editingProduct.isTan && !(Number(editingProduct.metersPerTan) > 0) && <p className="rounded-lg bg-[#fff8e8] p-3 text-xs text-[#6b5632]">Saved amounts: buy Rs. {Math.round(Number(editingProduct.averageCost || 0)).toLocaleString()} and sale Rs. {Math.round(Number(editingProduct.salePrice || 0)).toLocaleString()} per stock unit. This stock record does not currently show Tan length; check the original receipt before entering a replacement value.</p>}
            <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Tan / fabric type<input value={editValues.tanType} onChange={(event) => setEditValues((current) => ({ ...current, tanType: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 font-normal" /></label>
            <label className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">Meters per Tan<input type="number" min="0.01" step="0.01" required value={editValues.metersPerTan} onChange={(event) => setEditValues((current) => ({ ...current, metersPerTan: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 font-normal" /></label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {['buyPricePerMeter', 'salePricePerMeter'].map((field) => <label key={field} className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">{field === 'buyPricePerMeter' ? 'Purchase cost per meter (Rs.)' : 'Sale price per meter (Rs.)'}<input type="number" min="0" step="0.01" required value={editValues[field]} onChange={(event) => setEditValues((current) => ({ ...current, [field]: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 font-normal" /></label>)}
            </div>
            <p className="rounded-lg bg-[#f7faf5] p-3 text-xs text-[#718078]">Total purchase and sale prices per Tan are calculated from the per-meter rates and length.</p>
          </>}
          {[['stockQuantity', editValues.productType === 'tan' ? 'Quantity (Tan)' : 'Quantity (suits)', '1'], ...(editValues.productType === 'suit' ? [['averageCost', 'Purchase cost per suit (Rs.)', '0.01'], ['salePrice', 'Sale price per suit (Rs.)', '0.01']] : [])].map(([field, label, step]) => <label key={field} className="flex flex-col gap-1 text-sm font-semibold text-[#173b32]">{label}<input type="number" min="0" step={step} required value={editValues[field]} onChange={(event) => setEditValues((current) => ({ ...current, [field]: event.target.value }))} className="h-11 rounded-xl border border-[#dfe4dc] px-3 font-normal" /></label>)}
          {editError && <p role="alert" className="text-sm text-red-700">{editError}</p>}
          <div className="flex flex-wrap justify-between gap-2">{onDeleteProduct && <button type="button" disabled={editSaving} onClick={deleteProduct} className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">Delete</button>}<div className="ml-auto flex gap-2"><button type="button" disabled={editSaving} onClick={() => setEditingProduct(null)} className="rounded-lg border border-[#dfe4dc] px-4 py-2 text-sm font-semibold">Cancel</button><button type="submit" disabled={editSaving} className="rounded-lg bg-[#155b4b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{editSaving ? 'Saving...' : 'Save changes'}</button></div></div>
        </form>
      </div>}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 bg-[#203832]/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !reviewSaving) closeReview() }}>
          <form ref={reviewKeyboard.ref} onKeyDown={reviewKeyboard.onKeyDown} onSubmit={saveReview} className="w-full max-w-5xl max-h-[92vh] overflow-hidden rounded-2xl bg-white border border-[#e2e6df] shadow-2xl flex flex-col" role="dialog" aria-modal="true" aria-labelledby="stock-review-title">
            <div className="px-5 py-4 border-b border-[#edf0eb] flex items-center justify-between gap-4">
              <div>
                <h2 id="stock-review-title" className="text-lg sm:text-xl font-bold text-[#173b32]">Review stock</h2>
                <p className="mt-1 text-xs sm:text-sm text-[#718078]">Enter the physical available quantity. Differences will update stock up or down.</p>
              </div>
              <button type="button" aria-label="Close stock review" disabled={reviewSaving} onClick={closeReview} className="w-9 h-9 rounded-lg text-2xl text-[#718078] hover:bg-[#f6f8f1] disabled:opacity-50">×</button>
            </div>
            <div className="px-5 py-3 border-b border-[#edf0eb] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#52645c]">Audit period
                <select value={reviewPeriod} onChange={(event) => setReviewPeriod(event.target.value)} className="h-10 px-3 rounded-lg border border-[#dfe4dc] bg-white text-sm text-[#173b32]">
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#52645c]">Audit date
                <input type="date" value={reviewDate} onChange={(event) => setReviewDate(event.target.value)} className="h-10 px-3 rounded-lg border border-[#dfe4dc] bg-white text-sm text-[#173b32]" />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#52645c]">Stock availability
                <select value={reviewStockFilter} onChange={(event) => setReviewStockFilter(event.target.value)} className="h-10 px-3 rounded-lg border border-[#dfe4dc] bg-white text-sm text-[#173b32]">
                  <option value="all">All items</option>
                  <option value="in-stock">In stock</option>
                  <option value="out-of-stock">Out of stock</option>
                </select>
              </label>
              <label className="sm:col-span-3 flex flex-col gap-1 text-xs font-semibold text-[#52645c]">Search article or supplier
                <input type="search" list="review-article-suggestions" placeholder="Type an article, brand or supplier..." value={reviewQuery} onChange={(event) => setReviewQuery(event.target.value)} className="h-10 px-3 rounded-lg border border-[#dfe4dc] bg-white text-sm text-[#173b32]" />
                <datalist id="review-article-suggestions">{[...new Set(products.flatMap((product) => [product.article, product.code, product.name, product.supplier]).filter(Boolean))].filter((value) => value.toLowerCase().includes(reviewQuery.trim().toLowerCase())).slice(0, 12).map((value) => <option key={value} value={value} />)}</datalist>
              </label>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-left text-xs sm:text-sm min-w-[980px]">
                <thead className="sticky top-0 bg-[#f7faf5] text-[#718078] uppercase text-[10px] sm:text-[11px] tracking-wide">
                  <tr><th className="px-4 py-3">Article / brand</th><th className="px-4 py-3">Supplier / batch</th><th className="px-4 py-3">On hand</th><th className="px-4 py-3">Reserved</th><th className="px-4 py-3">Current available</th><th className="px-4 py-3">Counted available</th><th className="px-4 py-3">Cost per suit / Tan</th></tr>
                </thead>
                <tbody className="divide-y divide-[#edf0eb]">
                  {reviewProducts.map((product) => (
                    <tr key={product.id}>
                      <td className="px-4 py-3"><strong className="block text-[#173b32]">{product.article || product.code || '—'}</strong><small className="text-[#718078]">{product.name}</small></td>
                      <td className="px-4 py-3"><span className="block text-[#173b32]">{product.supplier}</span><small className="text-[#718078]">{product.batch}</small></td>
                      <td className="px-4 py-3">{Number(product.stockQuantity || 0)}</td>
                      <td className="px-4 py-3">{Number(product.reservedQuantity || 0)}</td>
                      <td className="px-4 py-3 font-semibold text-[#173b32]">{product.available}</td>
                      <td className="px-4 py-3"><input type="text" inputMode="numeric" pattern="[0-9]*" aria-label={`Counted available stock for ${product.article || product.code || product.name}`} value={counts[product.id] ?? ''} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setCounts((current) => ({ ...current, [product.id]: event.target.value.replace(/\D/g, '') }))} className="w-28 h-10 px-3 rounded-lg border border-[#dfe4dc] text-[#173b32] focus:outline-none focus:border-[#155b4b] focus:ring-2 focus:ring-[#155b4b]/15" /></td>
                      <td className="px-4 py-3 font-medium text-[#173b32]">{product.cost}</td>
                    </tr>
                  ))}
                  {!reviewProducts.length && <tr><td colSpan="7" className="px-4 py-10 text-center text-[#718078]">No items match this search or stock filter.</td></tr>}
                </tbody>
              </table>
            </div>
            {reviewError && <p className="px-5 py-2 text-sm text-red-600" role="alert">{reviewError}</p>}
            <div className="px-5 py-4 border-t border-[#edf0eb] flex justify-end gap-3">
              <button type="button" disabled={reviewSaving} onClick={closeReview} className="h-10 px-4 rounded-lg border border-[#dfe4dc] text-[#52645c] font-semibold disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={reviewSaving || !products.length} className="h-10 px-5 rounded-lg bg-[#155b4b] text-white font-semibold disabled:opacity-50">{reviewSaving ? 'Saving…' : 'Save stock count'}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  )
}

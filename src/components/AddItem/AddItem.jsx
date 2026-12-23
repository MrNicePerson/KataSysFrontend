import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { matchesProductSearch, exactProductMatch } from '../../data/productSearch.js'
import { initialSaleQuantity, moveSuggestion, saleQuantity } from '../../data/saleQuantity.js'
import { availableSellableQuantity, sellableProducts } from '../../data/sellableStock.js'

export default function AddItem({ onAddItem, onSkipEmptyItem, products = [] }) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState(initialSaleQuantity)
  const [price, setPrice] = useState('')
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [activeSuggestion, setActiveSuggestion] = useState(-1)
  const quantityRef = useRef(null)
  const priceRef = useRef(null)
  const fieldRef = useRef(null)
  const suggestionListRef = useRef(null)
  const quantityTouchedRef = useRef(false)
  const productRecords = sellableProducts(products)

  const articleLabel = (product) => product.articleName || product.articleNumber || product.article || product.itemCode || product.code || product.productName || product.itemName || product.name

  const isTan = (product) => product.productType === 'tan' || Boolean(product.tanType) || Number(product.metersPerTan) > 0
  const tanSaleRate = (product) => Number(product.salePricePerMeter ?? (Number(product.metersPerTan) > 0 ? Number(product.salePrice || 0) / Number(product.metersPerTan) : 0))
  const productDetails = (product) => [
    product.shade || product.colour || product.color,
    !isTan(product) && product.productName,
    product.itemName,
    product.itemCode,
    product.batchNumber,
    `${Math.max(0, Number(product.stockQuantity || 0) - Number(product.reservedQuantity || 0)).toLocaleString()} available`,
    `Rs. ${Number(isTan(product) ? tanSaleRate(product) : Number(product.salePrice || 0)).toLocaleString(undefined, { maximumFractionDigits: 0 })}${isTan(product) ? ' / meter' : ''}`,
  ].filter(Boolean).join(' · ')
  const productArticle = (product) => product.articleNumber || product.article || product.code

  const query = name.trim().toLowerCase()
  const suggestions = productRecords.filter((product) => product.active !== false && (!query || matchesProductSearch(product, query)))
  const highlightedIndex = activeSuggestion >= 0 && activeSuggestion < suggestions.length ? activeSuggestion : -1
  const pricedProduct = selectedProduct || productRecords.find((product) => exactProductMatch(product, name))
  const costPerItem = Number(pricedProduct?.averageCost || 0)
  const salePerItem = Number(price || 0) * (pricedProduct && isTan(pricedProduct) ? Number(pricedProduct.metersPerTan || 0) : 1)
  const priceStatus = !costPerItem || !salePerItem ? null : salePerItem < costPerItem - 0.005 ? 'loss' : salePerItem > costPerItem + 0.005 ? 'profit' : 'even'

  useEffect(() => {
    if (highlightedIndex < 0) return
    suggestionListRef.current?.querySelector(`[data-option-index="${highlightedIndex}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [highlightedIndex, suggestions.length])

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!fieldRef.current?.contains(event.target)) setSuggestionsOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const selectProduct = (product) => {
    setSelectedProduct(product)
    setName(articleLabel(product))
    setPrice(String(isTan(product) ? tanSaleRate(product) : product.salePrice || 0))
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    quantityRef.current?.focus()
  }

  useEffect(() => {
    if (!selectedProduct) return
    const latest = products.find((product) => product.id === selectedProduct.id)
    if (!latest || availableSellableQuantity(latest) <= 0 || latest.active === false) { setSelectedProduct(null); setName(''); setPrice(''); return }
    if (latest !== selectedProduct) {
      setSelectedProduct(latest)
      setName(articleLabel(latest))
      setPrice(String(isTan(latest) ? tanSaleRate(latest) : latest.salePrice ?? ''))
    }
  }, [products])

  const handleArticlePageKey = (event) => {
    if (event.key !== 'PageDown' && event.key !== 'PageUp') return false
    const form = fieldRef.current?.closest('form')
    const fields = [...(form?.querySelectorAll('#sale-item-search, input[name="quantity"], input[name="price"], button[type="submit"]') || [])]
    const index = fields.indexOf(event.target)
    if (event.key === 'PageDown' && index !== 0) return false
    const nextIndex = index + (event.key === 'PageDown' ? 1 : -1)
    if (index < 0 || nextIndex < 0 || nextIndex >= fields.length) return false
    event.preventDefault()
    event.stopPropagation()
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    fields[nextIndex].focus({ preventScroll: true })
    fields[nextIndex].scrollIntoView?.({ block: 'center', behavior: 'auto' })
    return true
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!name.trim()) {
      onSkipEmptyItem?.()
      return
    }
    const product = productRecords.find((entry) => entry.id === selectedProduct?.id) || (!selectedProduct && productRecords.find((entry) => exactProductMatch(entry, name)))
    if (selectedProduct && !product) return
    onAddItem({
      productId: product?.id,
      configuredSalePrice: product ? Number(isTan(product) ? tanSaleRate(product) : product.salePrice) : undefined,
      code: product?.code || product?.articleNumber || product?.itemCode || name.trim(),
      name: product ? (product.name || product.productName || articleLabel(product)) : name.trim(),
      articleNumber: product?.articleNumber || product?.article || product?.itemCode || product?.code || '',
      productName: product?.productName || product?.name || name.trim(),
      productType: product && isTan(product) ? 'tan' : 'suit',
      tanType: product?.tanType || '', batchNumber: product?.batchNumber || '', metersPerTan: Number(product?.metersPerTan || 0),
      salePricePerMeter: product && isTan(product) ? tanSaleRate(product) : 0,
      availableQuantity: product ? availableSellableQuantity(product) : undefined,
      quantity: saleQuantity(quantity),
      price: Number(price) || 0,
    })
    setName('')
    setQuantity(initialSaleQuantity)
    quantityTouchedRef.current = false
    setPrice('')
    setSelectedProduct(null)
    setSuggestionsOpen(false)
    setActiveSuggestion(-1)
    fieldRef.current?.querySelector('#sale-item-search')?.focus()
  }

  const handleSearchKeyDown = (event) => {
    if (handleArticlePageKey(event)) {
      return
    }
    if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestion((index) => moveSuggestion(index, 1, suggestions.length))
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestion((index) => moveSuggestion(index, -1, suggestions.length))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (suggestions.length && !suggestionsOpen) {
        setSuggestionsOpen(true)
        setActiveSuggestion(0)
      } else if (suggestions.length && suggestionsOpen) {
        selectProduct(suggestions[activeSuggestion >= 0 ? activeSuggestion : 0] || suggestions[0])
      } else {
        quantityRef.current?.focus()
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setSuggestionsOpen(false)
      setActiveSuggestion(-1)
    }
  }

  return (
    <section className="p-4 sm:p-6 lg:p-7 rounded-2xl bg-white border border-[#e2e6df] shadow-panel hover:border-[#155b4b]/20 hover:shadow-panel-hover transition-all">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-[#173b32] text-lg sm:text-xl lg:text-2xl font-semibold leading-tight">
          Add an item
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
        <div className="relative" ref={fieldRef} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setSuggestionsOpen(false)
            setActiveSuggestion(-1)
          }
        }}>
          <label htmlFor="sale-item-search" className="block text-[#173b32] text-sm sm:text-base font-semibold mb-2">
            Item name, article or colour
          </label>
          <input
            id="sale-item-search"
            className="w-full h-11 sm:h-12 px-3.5 sm:px-4 rounded-xl border border-[#dfe4dc] bg-white text-[#173b32] text-sm sm:text-base placeholder:text-[#7b857e] focus:outline-none focus:border-[#155b4b] focus:ring-3 focus:ring-[#155b4b]/15 transition-all"
            name="name"
            placeholder="Type item name, article or colour..."
            value={name}
            onClick={() => {
              if (suggestions.length) setSuggestionsOpen(true)
            }}
            onFocus={() => { if (suggestions.length) setSuggestionsOpen(true) }}
            onChange={(event) => {
              setName(event.target.value)
              setSelectedProduct(null)
              setActiveSuggestion(-1)
              setSuggestionsOpen(true)
              const normalized = event.target.value.trim().toLowerCase()
              const match = productRecords.find((product) => exactProductMatch(product, normalized))
              setPrice(match ? String(isTan(match) ? tanSaleRate(match) : match.salePrice || 0) : '')
            }}
            onKeyDown={handleSearchKeyDown}
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen && suggestions.length > 0}
            aria-controls="sale-product-suggestions"
            aria-activedescendant={highlightedIndex >= 0 ? `sale-product-option-${highlightedIndex}` : undefined}
          />

          {suggestionsOpen && suggestions.length > 0 && (
            <div
              className="absolute z-30 left-0 right-0 top-[calc(100%+6px)] max-h-60 overflow-y-auto rounded-xl border border-[#e2e6df] bg-white shadow-xl divide-y divide-[#edf0eb]"
              id="sale-product-suggestions"
              role="listbox"
              ref={suggestionListRef}
            >
              {suggestions.map((product, index) => (
                <button
                  className={`w-full p-3.5 sm:p-4 text-left transition-colors flex flex-col gap-0.5 cursor-pointer ${
                    index === (activeSuggestion < 0 ? 0 : activeSuggestion)
                      ? 'bg-[#eef4e8] text-[#12332d]'
                      : 'hover:bg-[#f6f9f2] text-[#12332d]'
                  }`}
                  type="button"
                  key={product.id}
                  id={`sale-product-option-${index}`}
                  data-option-index={index}
                  role="option"
                  aria-selected={index === (activeSuggestion < 0 ? 0 : activeSuggestion)}
                  onMouseEnter={() => setActiveSuggestion(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectProduct(product)}
                >
                  {isTan(product) ? <span className="text-xs font-bold text-[#7a5a2a]">Tan</span> : <><span className="w-fit rounded bg-[#e8f2e3] px-2 py-0.5 text-xs font-bold text-[#155b4b]">Suit</span>{productArticle(product) && <span className="text-sm sm:text-base text-black font-bold">Article: {productArticle(product)}</span>}</>}
                  {isTan(product) ? <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:text-[13px]"><strong>Tan name: {product.name}</strong><span>Type: {product.tanType}</span><span>Batch: {product.batchNumber}</span><span>Available: {Math.max(0, Number(product.stockQuantity || 0) - Number(product.reservedQuantity || 0))} Tan</span><span>Total length: {product.metersPerTan} meters / Tan</span><strong>Total price: Rs. {Math.round(Number(product.salePrice || 0)).toLocaleString(undefined, { maximumFractionDigits: 0 })} / Tan</strong><span>Per meter: Rs. {tanSaleRate(product).toLocaleString()}</span></div> : <><span className="text-xs sm:text-[13px] font-normal text-[#12332d]">Brand Name: {product.brandName || product.name || product.productName}</span><span className="text-xs sm:text-[13px] text-[#718078] font-medium">{productDetails(product)}</span></>}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] gap-4 items-end">
          <label className="flex flex-col gap-2">
            <span className="text-[#173b32] text-sm sm:text-base font-semibold">{selectedProduct && isTan(selectedProduct) ? 'Quantity (Tan)' : 'Quantity'}</span>
            <input
              ref={quantityRef}
              name="quantity"
              type="number"
              value={quantity}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => { quantityTouchedRef.current = true; setQuantity(event.target.value) }}
              onPaste={(event) => {
                if (quantityTouchedRef.current || quantity !== initialSaleQuantity) return
                const pasted = event.clipboardData.getData('text').trim()
                if (!/^\d+$/.test(pasted)) return
                event.preventDefault(); quantityTouchedRef.current = true; setQuantity(pasted)
              }}
              onKeyDown={(event) => {
                if (!quantityTouchedRef.current && quantity === initialSaleQuantity && /^\d$/.test(event.key)) {
                  event.preventDefault(); quantityTouchedRef.current = true; setQuantity(event.key); return
                }
                if (!quantityTouchedRef.current && quantity === initialSaleQuantity && ['Backspace', 'Delete'].includes(event.key)) {
                  event.preventDefault(); quantityTouchedRef.current = true; setQuantity(''); return
                }
                if (handleArticlePageKey(event)) return
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  event.preventDefault()
                  if (event.key === 'ArrowUp') fieldRef.current?.querySelector('#sale-item-search')?.focus()
                  else priceRef.current?.focus()
                  return
                }
                if (event.key === 'Enter') {
                  event.preventDefault()
                  priceRef.current?.focus()
                }
              }}
              min="1"
              step="1"
              max={selectedProduct && isTan(selectedProduct) ? Math.max(0, Number(selectedProduct.stockQuantity || 0) - Number(selectedProduct.reservedQuantity || 0)) : undefined}
              required
              className="w-full h-11 sm:h-12 px-3.5 sm:px-4 rounded-xl border border-[#dfe4dc] bg-white text-[#173b32] text-sm sm:text-base focus:outline-none focus:border-[#155b4b] focus:ring-3 focus:ring-[#155b4b]/15 transition-all"
            />
          </label>

          <label className="flex flex-col gap-2">
            <span className="text-[#173b32] text-sm sm:text-base font-semibold">{selectedProduct && isTan(selectedProduct) ? 'Price per meter (Rs.)' : 'Price per suit'}</span>
            <input
              ref={priceRef}
              name="price"
              type="number"
              placeholder="0"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              onKeyDown={handleArticlePageKey}
              min="0"
              required
              className={`w-full h-11 sm:h-12 px-3.5 sm:px-4 rounded-xl border text-sm sm:text-base font-semibold focus:outline-none focus:ring-3 transition-all ${priceStatus === 'loss' ? 'border-red-500 bg-red-50 text-red-800 focus:border-red-600 focus:ring-red-500/15' : priceStatus === 'profit' ? 'border-green-600 bg-green-50 text-green-800 focus:border-green-700 focus:ring-green-600/15' : 'border-[#dfe4dc] bg-white text-[#173b32] focus:border-[#155b4b] focus:ring-[#155b4b]/15'}`}
            />
            {priceStatus && <span className={`text-xs font-semibold ${priceStatus === 'loss' ? 'text-red-700' : priceStatus === 'profit' ? 'text-green-700' : 'text-[#718078]'}`}>{priceStatus === 'loss' ? 'Loss: price is below cost' : priceStatus === 'profit' ? 'Profit: price is above cost' : 'At cost'}</span>}
          </label>

          <button
            onKeyDown={handleArticlePageKey}
            className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto h-11 sm:h-12 px-6 flex items-center justify-center gap-2 rounded-xl bg-[#155b4b] hover:bg-[#104b3e] text-white text-sm sm:text-base font-semibold transition-all cursor-pointer shadow-sm active:scale-98 whitespace-nowrap"
            type="submit"
          >
            <Plus size={18} /> Add to cart →
          </button>
        </div>
      </form>
      {selectedProduct && isTan(selectedProduct) && <div className="mt-3 rounded-xl bg-[#f7faf5] p-3 text-sm text-[#52645c]">Length: {selectedProduct.metersPerTan} meters per Tan · Total: {Number(quantity || 0)} × {selectedProduct.metersPerTan} m × Rs. {Math.round(Number(price || 0)).toLocaleString()} = <strong className="text-[#155b4b]">Rs. {(Number(quantity || 0) * Number(selectedProduct.metersPerTan || 0) * Number(price || 0)).toLocaleString()}</strong>. Tan is sold whole.</div>}

      <p className="mt-4 text-xs sm:text-[13px] text-[#7e8982]">
        Use ↑ ↓ to choose a result. Enter moves to the next field.
      </p>
    </section>
  )
}

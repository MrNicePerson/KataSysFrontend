export const configuredSalePrice = (product) => Number(product.productType === 'tan' ? product.salePricePerMeter : product.salePrice)

export const cartItemLabel = (item) => String(item.productType === 'tan' ? item.name : item.articleNumber || item.article || item.code || item.name || 'this item')

// How many units of each product the cart is asking for, counting every row that
// sells the same product. Return rows put stock back, so they are left out.
export function cartNeededByProduct(items = []) {
  return items.reduce((needed, row) => {
    if (row.isReturn || !row.productId) return needed
    return needed.set(row.productId, (needed.get(row.productId) || 0) + Number(row.quantity || 0))
  }, new Map())
}

// The cart rows that cannot be sold right now, one entry per product, so the
// caller can name them instead of only saying that something is wrong.
export function cartStockProblems(items = []) {
  const needed = cartNeededByProduct(items)
  const reported = new Set()
  const problems = []
  for (const item of items) {
    if (item.isReturn || item.originalSaleId || reported.has(item.productId)) continue
    const wanted = needed.get(item.productId) ?? Number(item.quantity || 0)
    const available = Number(item.availableQuantity || 0)
    if (!item.stockUnavailable && wanted <= available) continue
    reported.add(item.productId)
    problems.push({ productId: item.productId, label: cartItemLabel(item), needed: wanted, available, unavailable: Boolean(item.stockUnavailable) })
  }
  return problems
}

export function cartStockProblemMessage(problems, limit = 4) {
  if (!problems.length) return ''
  const described = problems.slice(0, limit).map((problem) => problem.unavailable
    ? `${problem.label} is no longer in stock`
    : `${problem.label} (need ${problem.needed}, available ${problem.available})`)
  const rest = problems.length - described.length
  return `Not enough available stock: ${described.join('; ')}${rest > 0 ? `; and ${rest} more item${rest > 1 ? 's' : ''}` : ''}. Update the cart before saving.`
}

export function refreshCartStock(items, products, restoredItems = []) {
  const restoredByProduct = restoredItems.reduce((quantities, item) => {
    if (item.productId && !item.isReturn && !item.returnQuantity) quantities.set(item.productId, (quantities.get(item.productId) || 0) + Number(item.quantity || 0))
    return quantities
  }, new Map())
  return items.map((item) => {
    if (item.isReturn || item.originalSaleId) return item
    const product = products.find((entry) => entry.id === item.productId)
    if (!product || product.active === false) return { ...item, availableQuantity: 0, stockUnavailable: true }
    const configuredPrice = configuredSalePrice(product)
    const changed = (item.configuredSalePrice != null && item.configuredSalePrice !== configuredPrice) || (item.productType === 'tan' && Number(item.metersPerTan) !== Number(product.metersPerTan))
    return { ...item, name: product.name, productName: product.name, code: product.code, articleNumber: product.article || product.code, batchNumber: product.batchNumber, availableQuantity: Math.max(0, Number(product.stockQuantity || 0) - Number(product.reservedQuantity || 0) + (restoredByProduct.get(product.id) || 0)), stockUnavailable: false, stockPriceChanged: item.stockPriceChanged || changed, nextStockPrice: configuredPrice, nextMetersPerTan: Number(product.metersPerTan || 0) }
  })
}

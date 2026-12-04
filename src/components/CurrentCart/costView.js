// What a cart line cost the shop to buy, so the counter can see its floor while bargaining.
// averageCost is held per stock unit, and for a Tan product that unit is a whole Tan, so the
// one multiplication covers both kinds. A line whose product has no recorded cost falls back
// to what it cost when an earlier bill sold it, and otherwise counts as unknown rather than
// as free, which would make the margin look better than it is.
const isSaleLine = (item) => !item.isReturn && !item.returnQuantity

export function unitCost(item, products = []) {
  const product = products.find((entry) => entry.id === item.productId)
  const cost = product?.averageCost ?? item.unitCostAtSale
  return cost == null || cost === '' ? null : Number(cost)
}

export function lineCost(item, products = []) {
  if (!isSaleLine(item)) return 0
  const cost = unitCost(item, products)
  return cost == null ? 0 : Number(item.quantity || 0) * cost
}

export function cartCost(items = [], products = []) {
  return items.reduce((sum, item) => sum + lineCost(item, products), 0)
}

// True when at least one line has no cost behind it, so the figures below are read as the
// incomplete picture they are instead of as a real margin.
export function costIncomplete(items = [], products = []) {
  return items.filter(isSaleLine).some((item) => unitCost(item, products) == null)
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { cartCost, costIncomplete, lineCost, unitCost } from './costView.js'

const products = [
  { id: 'p1', name: 'Malai Print', averageCost: 3000 },
  { id: 'p2', name: 'Nureh Premier', averageCost: 4000 },
  { id: 'tan1', name: 'Dhanak', productType: 'tan', metersPerTan: 12, averageCost: 2400, buyPricePerMeter: 200 },
  { id: 'p3', name: 'Old stock', averageCost: 0 },
]

test('a line costs the quantity times what the shop paid for one stock unit', () => {
  assert.equal(lineCost({ productId: 'p1', quantity: 4 }, products), 12000)
  // For a Tan the stock unit is a whole Tan, so the metres never enter the multiplication.
  assert.equal(lineCost({ productId: 'tan1', quantity: 3, productType: 'tan', metersPerTan: 12 }, products), 7200)
})

test('returns are left out, because they are money going back, not stock being bought', () => {
  assert.equal(lineCost({ productId: 'p1', quantity: 2, isReturn: true }, products), 0)
  assert.equal(cartCost([{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1, returnQuantity: 1 }], products), 6000)
})

test('a line with no cost behind it is flagged rather than counted as free', () => {
  const cart = [{ productId: 'p1', quantity: 1 }, { productId: 'unknown', quantity: 5 }]
  assert.equal(unitCost({ productId: 'unknown' }, products), null)
  assert.equal(costIncomplete(cart, products), true)
  assert.equal(cartCost(cart, products), 3000, 'the unknown line adds nothing')
  assert.equal(costIncomplete([{ productId: 'p1', quantity: 1 }], products), false)
})

test('a product priced at zero is a real cost, not a missing one', () => {
  assert.equal(unitCost({ productId: 'p3' }, products), 0)
  assert.equal(costIncomplete([{ productId: 'p3', quantity: 2 }], products), false)
})

test('an item sold before its product was deleted still remembers what it cost', () => {
  assert.equal(lineCost({ productId: 'gone', quantity: 2, unitCostAtSale: 1500 }, products), 3000)
})

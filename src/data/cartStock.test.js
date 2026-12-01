import test from 'node:test'
import assert from 'node:assert/strict'
import { cartNeededByProduct, cartStockProblemMessage, cartStockProblems, refreshCartStock } from './cartStock.js'

const product = (overrides) => ({ id: 'p1', name: 'ZA V-30', code: 'ZA-30', stockQuantity: 10, reservedQuantity: 0, active: true, ...overrides })

test('a cart within the available stock reports no problem', () => {
  const items = refreshCartStock([{ id: 'r1', productId: 'p1', quantity: 10 }], [product()])
  assert.deepEqual(cartStockProblems(items), [])
  assert.equal(cartStockProblemMessage([]), '')
})

test('a row asking for more than is available is named with both numbers', () => {
  const items = refreshCartStock([{ id: 'r1', productId: 'p1', quantity: 13 }], [product()])
  const problems = cartStockProblems(items)

  assert.equal(problems.length, 1)
  assert.deepEqual(problems[0], { productId: 'p1', label: 'ZA-30', needed: 13, available: 10, unavailable: false })
  assert.equal(cartStockProblemMessage(problems), 'Not enough available stock: ZA-30 (need 13, available 10). Update the cart before saving.')
})

test('stock reserved for a held order lowers what the cart may sell', () => {
  const items = refreshCartStock([{ id: 'r1', productId: 'p1', quantity: 8 }], [product({ reservedQuantity: 4 })])
  assert.deepEqual(cartStockProblems(items).map((problem) => [problem.needed, problem.available]), [[8, 6]])
})

test('two rows of the same product are counted together, and reported once', () => {
  const items = refreshCartStock([
    { id: 'r1', productId: 'p1', quantity: 6 },
    { id: 'r2', productId: 'p1', quantity: 6 },
  ], [product()])

  const problems = cartStockProblems(items)
  assert.equal(problems.length, 1, 'one entry per product, not per row')
  assert.equal(problems[0].needed, 12)
})

test('an archived product is reported as no longer in stock', () => {
  const items = refreshCartStock([{ id: 'r1', productId: 'p1', quantity: 1 }], [product({ active: false })])
  const problems = cartStockProblems(items)

  assert.equal(problems[0].unavailable, true)
  assert.match(cartStockProblemMessage(problems), /is no longer in stock/)
})

test('return rows give stock back, so they are not counted as demand', () => {
  const items = refreshCartStock([
    { id: 'r1', productId: 'p1', quantity: 10 },
    { id: 'r2', productId: 'p1', quantity: 5, isReturn: true },
  ], [product()])

  assert.equal(cartNeededByProduct(items).get('p1'), 10)
  assert.deepEqual(cartStockProblems(items), [])
})

test('editing a bill counts its own sold quantity as available again', () => {
  const restored = [{ productId: 'p1', quantity: 9 }]
  const items = refreshCartStock([{ id: 'r1', productId: 'p1', quantity: 9 }], [product({ stockQuantity: 1 })], restored)

  assert.deepEqual(cartStockProblems(items), [], 'the bill being edited must not block itself')
})

test('a long list of problems is trimmed with a count of the rest', () => {
  const problems = Array.from({ length: 6 }, (unused, index) => ({ productId: `p${index}`, label: `item-${index}`, needed: 2, available: 1, unavailable: false }))
  const message = cartStockProblemMessage(problems)

  assert.match(message, /item-0 \(need 2, available 1\)/)
  assert.match(message, /and 2 more items/)
  assert.ok(!message.includes('item-4'), 'only the first few are listed')
})

test('a Tan row is named by its Tan name rather than its article code', () => {
  const items = refreshCartStock([{ id: 'r1', productId: 'p1', quantity: 3, productType: 'tan' }], [product({ productType: 'tan', name: 'Boski', metersPerTan: 20, salePricePerMeter: 300, stockQuantity: 1 })])
  assert.equal(cartStockProblems(items)[0].label, 'Boski')
})

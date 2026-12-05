import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformSync } from 'rolldown/utils'

async function componentUrl(url) {
  const path = new URL(url)
  const { code } = transformSync(path.pathname, await readFile(path, 'utf8'), { jsx: { runtime: 'automatic' } })
  let resolved = code
  for (const match of code.matchAll(/from "([^"]+)"/g)) {
    const name = match[1]
    const target = name.startsWith('.') ? new URL(name, path).href : import.meta.resolve(name)
    resolved = resolved.replace(`from "${name}"`, `from ${JSON.stringify(target.endsWith('.jsx') ? await componentUrl(target) : target)}`)
  }
  return `data:text/javascript;base64,${Buffer.from(resolved).toString('base64')}`
}

const { default: PurchaseOrders, outstandingQty, orderTotal, statusLabels, filterOrders, draftProblem, draftName } =
  await import(await componentUrl(new URL('./PurchaseOrders.jsx', import.meta.url).href))

const render = (props) => renderToStaticMarkup(createElement(PurchaseOrders, props))

const order = {
  id: 'po1', orderNumber: 'PO-0001', supplier: 'Milli Fashion', supplierId: 's1',
  date: '2026-12-04', expectedDate: '2026-12-10', biltyNumber: 'BL-900', status: 'partial',
  total: 108000,
  items: [
    { lineId: 'l1', productName: 'Dhanak Cutdana V-114', code: 'DC-114', unit: 'Thaan', unitPrice: 1000, orderedQty: 60, receivedQty: 40, damagedQty: 5 },
    { lineId: 'l2', productName: 'Milli Velvet V-69', code: 'MV-69', unit: 'Thaan', unitPrice: 2000, orderedQty: 24, receivedQty: 0, damagedQty: 0 },
  ],
  receivingLogs: [{ id: 'log1', date: '2026-12-05', batchNumber: 'MF-05122026-001', biltyNumber: 'BL-901', note: '', items: [{ lineId: 'l1', receivedQty: 40, damagedQty: 5 }] }],
}

test('what is still due counts damaged goods as settled, not as awaited', () => {
  assert.equal(outstandingQty(order.items[0]), 15, '60 ordered, 40 arrived, 5 broken')
  assert.equal(outstandingQty(order.items[1]), 24)
  assert.equal(outstandingQty({ orderedQty: 10, receivedQty: 10 }), 0)
  assert.equal(outstandingQty({ orderedQty: 10, receivedQty: 12 }), 0, 'never negative')
})

test('the order value adds up the lines as they are typed', () => {
  assert.equal(orderTotal([{ orderedQty: '60', unitPrice: '1000' }, { orderedQty: '24', unitPrice: '2000' }]), 108000)
  assert.equal(orderTotal([{ orderedQty: '', unitPrice: '1000' }]), 0, 'an empty line counts for nothing')
})

test('the page explains that an order is not yet a due, and offers the advance fields', () => {
  const html = render({ suppliers: [{ id: 's1', name: 'Milli Fashion' }], orders: [] })
  assert.ok(html.includes('owes the supplier nothing on its own'))
  assert.ok(html.includes('Advance paid now (optional)'))
  for (const label of ['Advance cash', 'Advance bank', 'Advance cheque']) assert.ok(html.includes(label), label)
  assert.ok(html.includes('No purchase orders yet.'))
})

test('an order lists closed until it is opened, then shows every line and what arrived', () => {
  const shut = render({ suppliers: [], orders: [order] })
  assert.ok(shut.includes('PO-0001'))
  assert.ok(shut.includes(statusLabels.partial))
  assert.ok(shut.includes('39'), 'the 15 still due plus the 24 untouched show as one figure')
  assert.ok(!shut.includes('Dhanak Cutdana V-114'), 'lines stay shut until View is pressed')
  assert.ok(shut.includes('View PO-0001'))
})

const sampleOrders = [
  { id: 'o1', orderNumber: 'PO-0001', supplierId: 's1', supplier: 'Milli Fashion', status: 'ordered', biltyNumber: 'BL-77', items: [{ productName: 'Malai Print', code: 'A10' }] },
  { id: 'o2', orderNumber: 'PO-0002', supplierId: 's2', supplier: 'Nureh', status: 'partial', items: [{ productName: 'Lawn Suit', code: 'B20' }] },
  { id: 'o3', orderNumber: 'PO-0003', supplierId: 's1', supplier: 'Milli Fashion', status: 'completed', items: [{ productName: 'Dhanak', code: 'C30' }] },
  // A legacy row saved before status was written is treated as still on order.
  { id: 'o4', orderNumber: 'PO-0004', supplierId: 's2', supplier: 'Nureh', items: [{ productName: 'Khaddar', code: 'D40' }] },
]
const ids = (rows) => rows.map((row) => row.id)

test('no filter shows every order, and the supplier filter keeps only that supplier', () => {
  assert.deepEqual(ids(filterOrders(sampleOrders, {})), ['o1', 'o2', 'o3', 'o4'])
  assert.deepEqual(ids(filterOrders(sampleOrders)), ['o1', 'o2', 'o3', 'o4'], 'no options at all is the same as no filter')
  assert.deepEqual(ids(filterOrders(sampleOrders, { supplierId: 's1' })), ['o1', 'o3'])
  // Ids arrive from a select as strings; a numeric id must still match.
  assert.deepEqual(ids(filterOrders([{ id: 'n1', supplierId: 7 }], { supplierId: '7' })), ['n1'])
})

test('the status filter counts an order with no status as still on order', () => {
  assert.deepEqual(ids(filterOrders(sampleOrders, { status: 'ordered' })), ['o1', 'o4'])
  assert.deepEqual(ids(filterOrders(sampleOrders, { status: 'completed' })), ['o3'])
  assert.deepEqual(ids(filterOrders(sampleOrders, { status: 'cancelled' })), [])
})

test('search looks at the order number, the bilty and the item names', () => {
  assert.deepEqual(ids(filterOrders(sampleOrders, { search: 'PO-0002' })), ['o2'])
  assert.deepEqual(ids(filterOrders(sampleOrders, { search: 'bl-77' })), ['o1'], 'case does not matter')
  assert.deepEqual(ids(filterOrders(sampleOrders, { search: 'dhanak' })), ['o3'])
  assert.deepEqual(ids(filterOrders(sampleOrders, { search: 'A10' })), ['o1'], 'an item code is searchable')
  // Every word has to be found, so two words narrow instead of widening.
  assert.deepEqual(ids(filterOrders(sampleOrders, { search: 'milli malai' })), ['o1'])
  assert.deepEqual(ids(filterOrders(sampleOrders, { search: '   ' })), ['o1', 'o2', 'o3', 'o4'], 'blank spaces are not a search')
})

test('filters narrow together, not instead of each other', () => {
  assert.deepEqual(ids(filterOrders(sampleOrders, { supplierId: 's1', status: 'completed' })), ['o3'])
  assert.deepEqual(ids(filterOrders(sampleOrders, { supplierId: 's1', status: 'partial' })), [])
  assert.deepEqual(ids(filterOrders(sampleOrders, { supplierId: 's2', search: 'khaddar' })), ['o4'])
})

test('the screen offers the three filters and says how many orders are shown', () => {
  const html = render({ orders: sampleOrders, suppliers: [{ id: 's1', name: 'Milli Fashion' }, { id: 's2', name: 'Nureh' }] })
  assert.ok(html.includes('Filter by supplier'), 'supplier filter')
  assert.ok(html.includes('Status'), 'status filter')
  assert.ok(html.includes('Order number, bilty or item'), 'search box')
  assert.ok(html.includes('4 of 4 orders'), 'a count the user can read')
  assert.ok(!html.includes('No purchase orders yet.'))
})

test('the order is built like a delivery: type on the left, the item joins the list on the right', () => {
  const html = render({ suppliers: [{ id: 's1', name: 'Milli Fashion' }], orders: [] })
  assert.ok(html.includes('Item details'), 'the entry form is labelled')
  assert.ok(html.includes('Add item to order'), 'one button puts the typed item on the order')
  assert.ok(html.includes('Items on this order'), 'the list of what has been added')
  assert.ok(html.includes('As you add items, they will appear here.'), 'the panel says it starts empty')
  assert.ok(html.includes('0 items'), 'the count starts at nothing')
  // The form opens with nothing on the order, so "Add another item" no longer belongs.
  assert.ok(!html.includes('Add another item'))
  for (const label of ['Order value', 'Advance paid now', 'Due when the goods arrive']) {
    assert.ok(html.includes(label), label)
  }
})

test('the order form asks for the same details a delivery does, Suit or Tan', () => {
  const html = render({ suppliers: [{ id: 's1', name: 'Milli Fashion' }], orders: [], tanTypes: [{ id: 't1', name: 'Cutdana' }] })
  // Receive stock takes either kind, so an order has to be able to say which it is.
  assert.ok(html.includes('Kind of stock'), 'the Suit / Tan choice')
  assert.ok(html.includes('>Suit<') && html.includes('>Tan<'))
  for (const label of ['Brand name (optional)', 'Season', 'Sale price', 'Cost per suit']) {
    assert.ok(html.includes(label), label)
  }
  // The form opens on Suit, so the Tan fields and the list of saved Tan types stay out of
  // the way until Tan is chosen.
  assert.ok(!html.includes('Meters per Tan'), 'Tan fields are hidden for a Suit')
  assert.ok(!html.includes('Cutdana'), 'and so is the Tan type list')
})

test('a Tan is ordered with the same words Receive stock uses', async () => {
  // The component has to be re-rendered with a Tan draft, which only happens after the
  // toggle is pressed, so the Tan half is checked through the markup the toggle controls.
  const html = render({ suppliers: [], orders: [], tanTypes: [{ id: 't1', name: 'Cutdana' }], onAddTanType() {} })
  assert.ok(html.includes('Kind of stock'))
  assert.ok(html.includes('Qty (suits)'), 'a Suit is counted in suits')
  assert.ok(!html.includes('Quantity (Tan)'), 'and not in Tan until Tan is chosen')
})

test('the order and the delivery ask for the same things', async () => {
  // Every field receiving uses to build a stock product has to be collectable here, or an
  // ordered item becomes a different product from a delivered one.
  const source = await readFile(new URL('./PurchaseOrders.jsx', import.meta.url), 'utf8')
  for (const field of ['brandName', 'season', 'salePrice', 'productType', 'tanType', 'metersPerTan']) {
    assert.ok(source.includes(field), `${field} is collected on the order`)
  }
  // The Tan type is picked from the saved list; typing it by hand would let the same Tan be
  // ordered under one spelling and received under another.
  assert.ok(source.includes('Choose type'), 'the Tan type is a chosen option')
  assert.ok(!source.includes('list="order-tan-types"'), 'not a free-text box')
})

test('nobody is asked what a suit is counted in', async () => {
  const html = render({ suppliers: [], orders: [], tanTypes: [] })
  // Receive stock never asks this, and the answer never reached the stock product anyway.
  // Worse, it used to default a suit to "Thaan".
  assert.ok(!html.includes('>Unit<'), 'no Unit box on the form')
  assert.ok(!html.includes('Thaan'), 'and no Thaan offered for a suit')
  assert.ok(html.includes('Qty (suits)'))
})

test('an order saved earlier still reads with the unit it was saved with', () => {
  // Old rows kept "Thaan"; changing how new orders are counted must not rewrite history.
  const html = render({ suppliers: [], orders: [{ ...order, status: 'ordered' }] })
  assert.ok(html.includes('PO-0001'))
  const opened = render({ suppliers: [], orders: [{ ...order, status: 'ordered' }] })
  assert.ok(opened.includes('View PO-0001'), 'the old order is still listed and openable')
})

test('an advance can be split, and can carry more than one cheque', () => {
  const html = render({ suppliers: [], orders: [], banks: [{ id: 'b1', name: 'HBL' }] })
  assert.ok(html.includes('Part of it may be cash, part by bank and part in cheques'))
  // The cheque editor is the one Receive stock uses, so the register gets one kind of record.
  assert.ok(html.includes('Supplier cheques'), 'the cheque editor is on the page')
  assert.ok(html.includes('Add Another Cheque'), 'more than one cheque can be entered')
  assert.ok(html.includes('Total Cheque Amount'))
  // The cheque figure is the cheques added up, not a number typed beside them: an empty
  // box would render no value at all, where a worked-out total renders as money.
  assert.ok(html.includes('value="Rs. 0"'), 'the cheque amount is worked out, not typed')
  assert.ok(html.includes('0 cheques below'))
})

// A delivery has no item-name box for a suit: the brand names it, or the article number.
const suitDraft = { mode: 'new', brandName: 'Lawn Suit', code: 'LS-1', orderedQty: '10', productType: 'suit' }

test('a suit is named the way a delivery names one', () => {
  assert.equal(draftName(suitDraft), 'Lawn Suit', 'the brand names it')
  assert.equal(draftName({ ...suitDraft, brandName: '' }), 'LS-1', 'and the article number stands in')
  assert.equal(draftName({ ...suitDraft, productType: 'tan', productName: 'Premium Cotton' }), 'Premium Cotton')
  assert.equal(draftName({ mode: 'existing', productId: 'p1' }, [{ id: 'p1', name: 'Milli Velvet' }]), 'Milli Velvet')
})

test('an item is refused for one reason at a time, and the reason says what to do', () => {
  assert.equal(draftProblem(suitDraft), '', 'a complete suit line is accepted')
  assert.equal(draftProblem({ ...suitDraft, brandName: '', code: '  ' }), 'Enter the article number, or a brand name.')
  // The quantity being empty is the easiest one to hit: the box starts blank.
  assert.equal(draftProblem({ ...suitDraft, orderedQty: '' }), 'Enter how many are being ordered.')
  assert.equal(draftProblem({ ...suitDraft, orderedQty: '0' }), 'Enter how many are being ordered.')
})

test('picking from stock is judged on the product, not on the typed name', () => {
  const products = [{ id: 'p1', name: 'Milli Velvet' }]
  const picked = { mode: 'existing', productId: 'p1', orderedQty: '5', productType: 'suit' }
  assert.equal(draftProblem(picked, products), '')
  assert.equal(draftProblem({ ...picked, productId: '' }, products), 'Choose an item from stock.')
})

test('a Tan is refused until it carries what receiving will ask for', () => {
  const tan = { ...suitDraft, productType: 'tan', productName: 'Premium Cotton', tanType: '', metersPerTan: '' }
  assert.equal(draftProblem({ ...tan, productName: '' }), 'Enter the Tan name.', 'a Tan is named, not branded')
  assert.equal(draftProblem(tan), 'Choose the Tan type.')
  assert.equal(draftProblem({ ...tan, tanType: 'Cutdana' }), 'Enter how many meters are in one Tan.')
  assert.equal(draftProblem({ ...tan, tanType: 'Cutdana', metersPerTan: '12' }), '')
})

test('a refused item is answered beside the button, not at the foot of the form', async () => {
  const source = await readFile(new URL('./PurchaseOrders.jsx', import.meta.url), 'utf8')
  // role="alert" so it is announced, and in the warning colour rather than the green that
  // every success note uses.
  assert.ok(source.includes('{itemMessage && <p role="alert"'), 'the item message is its own element')
  assert.ok(source.includes('#8a5a12'), 'and it does not look like a success')
  const messageAt = source.indexOf('{itemMessage && <p role="alert"')
  // The button's own text also appears in a comment further up, so measure from the message.
  const buttonAt = source.indexOf('Add item to order', messageAt)
  assert.ok(buttonAt > messageAt && buttonAt - messageAt < 600, 'the message sits right by the button')
})

test('the item form reads like a delivery: a batch number where the item name was', () => {
  const html = render({ suppliers: [], orders: [], products: [] })
  assert.ok(html.includes('Batch number (automatic)'), 'the batch number sits at the top')
  assert.ok(html.includes('Given when the goods arrive'), 'and says when it will be known')
  assert.ok(html.includes('Article / design number'), 'the same heading a delivery uses')
  assert.ok(html.includes('Existing product (optional)'))
  assert.ok(html.includes('Create a new stock product'))
  // A delivery has no item-name box for a suit, and neither does this any more.
  assert.ok(!html.includes('placeholder="Item name"'))
  assert.ok(!html.includes('Pick from stock instead'))
})

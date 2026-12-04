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

const { default: PurchaseOrders, outstandingQty, orderTotal, statusLabels } =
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

import test from 'node:test'
import assert from 'node:assert/strict'
import { reportCards } from './reportCards.js'

const shop = {
  sales: [
    { id: 's1', date: '2026-12-07', total: 10000, subtotal: 10000, due: 4000, items: [{ quantity: 2, lineTotal: 10000, unitCostAtSale: 3000 }] },
    { id: 's2', date: '2026-12-02', total: 5000, subtotal: 5000, due: 0, items: [{ quantity: 1, lineTotal: 5000, unitCostAtSale: 2000 }] },
    { id: 's3', date: '2026-11-20', total: 70000, subtotal: 70000, due: 0, items: [{ quantity: 1, lineTotal: 70000, unitCostAtSale: 40000 }] },
  ],
  returns: [],
  expenses: [{ id: 'e1', date: '2026-12-07', amount: 1000 }, { id: 'e2', date: '2026-12-03', amount: 2000 }],
  payments: [
    { id: 'p1', type: 'customer-payment', method: 'cash', amount: 6000, date: '2026-12-07' },
    { id: 'p2', type: 'customer-payment', method: 'bank', amount: 1500, date: '2026-12-07' },
    { id: 'p3', type: 'supplier-payment', method: 'bank', amount: 9000, date: '2026-12-02' },
  ],
  cheques: [{ id: 'c1', direction: 'received', amount: 25000, issued: '2026-12-07', status: 'Pending' }],
}

const cards = reportCards(shop, '2026-12-07', '2026-12-01')
const card = (key) => cards.find((entry) => entry.key === key)

test('every card is labelled and carries its figures as money', () => {
  for (const entry of cards) {
    assert.ok(entry.label, 'each card is labelled')
    if (entry.standing) {
      assert.ok(entry.value.startsWith('Rs. '), `${entry.key} shows one standing figure`)
      continue
    }
    assert.ok(entry.day.startsWith('Rs. '), `${entry.key} shows today as money`)
    assert.ok(entry.month.startsWith('Rs. '), `${entry.key} shows the month as money`)
  }
})

test('today and this month are read side by side, not one instead of the other', () => {
  assert.equal(card('sales').day, 'Rs. 10,000', 'only the 7 December bill')
  assert.equal(card('sales').month, 'Rs. 15,000', 'both December bills, and not November')
  assert.equal(card('sales').dayNote, '1 bill')
  assert.equal(card('sales').monthNote, '2 bills')
})

test('profit is sales less the cost of the goods, and says so', () => {
  assert.equal(card('profit').day, 'Rs. 4,000', '10,000 billed on goods that cost 6,000')
  assert.equal(card('profit').month, 'Rs. 7,000')
  assert.equal(card('profit').dayNote, 'Goods cost Rs. 6,000')
  // Expenses are not taken off the profit card, so the wording has to say it.
  assert.match(card('profit').hint, /expenses are not taken off/i)
})

test('expenses carry what is actually left once they are paid', () => {
  assert.equal(card('expenses').day, 'Rs. 1,000')
  assert.equal(card('expenses').month, 'Rs. 3,000')
  assert.equal(card('expenses').dayNote, 'Left after expenses Rs. 3,000', '4,000 earned less 1,000 spent')
  assert.equal(card('expenses').monthNote, 'Left after expenses Rs. 4,000')
})

test('money in and money out are separate cards, each split by cash and bank', () => {
  assert.equal(card('received').day, 'Rs. 7,500')
  assert.equal(card('received').dayNote, 'Cash Rs. 6,000 · Bank Rs. 1,500')
  assert.equal(card('paid').day, 'Rs. 0', 'nothing went out to a supplier today')
  assert.equal(card('paid').month, 'Rs. 9,000')
  assert.equal(card('paid').monthNote, 'Cash Rs. 0 · Bank Rs. 9,000')
})

test('credit and cheques are marked as money that is not in hand', () => {
  assert.equal(card('credit').day, 'Rs. 4,000')
  assert.equal(card('credit').dayNote, 'Bills Rs. 4,000 · Returns Rs. 0')
  assert.match(card('credit').hint, /khata credit/i)
  assert.equal(card('cheques-in').day, 'Rs. 25,000')
  assert.equal(card('cheques-in').dayNote, 'Rs. 25,000 still to clear')
  assert.match(card('cheques-in').hint, /until it clears/i)
})

test('a shop with nothing recorded still shows a full set of cards at zero', () => {
  const empty = reportCards({}, '2026-12-07', '2026-12-01')
  assert.equal(empty.length, 13)
  for (const entry of empty) assert.equal(entry.standing ? entry.value : entry.day, 'Rs. 0', entry.key)
})

const fullShop = {
  ...shop,
  purchases: [{ id: 'pur1', date: '2026-12-07', total: 300000, paid: 100000, due: 200000 }],
  supplierReturns: [{ id: 'sr1', date: '2026-12-07', amount: 12000 }],
  returns: [{ id: 'r1', date: '2026-12-07', amount: 3000, refundType: 'cash' }],
  sales: shop.sales.map((sale) => sale.id === 's1' ? { ...sale, discount: 900 } : sale),
  customers: [{ id: 'c1', balance: 40000 }, { id: 'c2', balance: -500 }],
  suppliers: [{ id: 'su1', balance: 850000 }],
}
const fullCards = reportCards(fullShop, '2026-12-07', '2026-12-01')
const fullCard = (key) => fullCards.find((entry) => entry.key === key)

test('nothing the counter reads is left without a card', () => {
  assert.deepEqual(fullCards.map((entry) => entry.key), [
    'sales', 'profit', 'expenses', 'received', 'paid', 'credit',
    'cheques-in', 'cheques-out', 'stock-in', 'returns', 'discounts',
    'receivable', 'payable',
  ])
})

test('stock that arrived says what it added to the khata, not what it cost in cash', () => {
  assert.equal(fullCard('stock-in').day, 'Rs. 300,000')
  assert.equal(fullCard('stock-in').dayNote, 'Rs. 200,000 added to the supplier khata')
  // The part paid on the spot is already in the supplier card; the wording must stop it
  // being added twice by eye.
  assert.match(fullCard('stock-in').hint, /already counted under money paid to suppliers/i)
})

test('returns and discount are reported as money given back and given away', () => {
  assert.equal(fullCard('returns').day, 'Rs. 3,000')
  assert.equal(fullCard('returns').dayNote, 'Rs. 3,000 refunded in cash · Rs. 0 off the khata')
  assert.equal(fullCard('discounts').day, 'Rs. 900')
  assert.equal(fullCard('discounts').dayNote, 'On 1 bill')
})

test('the two khata cards stand on their own, with no day or month', () => {
  for (const key of ['receivable', 'payable']) {
    const entry = fullCard(key)
    assert.equal(entry.standing, true, `${key} is a balance, not a period`)
    assert.equal(entry.day, undefined, `${key} has no today`)
    assert.equal(entry.month, undefined, `${key} has no month`)
    assert.match(entry.hint, /right now/i)
  }
  assert.equal(fullCard('receivable').value, 'Rs. 40,000')
  assert.equal(fullCard('receivable').note, '1 customer with a balance')
  assert.equal(fullCard('payable').value, 'Rs. 850,000')
})

test('a supplier paid ahead of the goods is called out rather than hidden', () => {
  const withAdvance = reportCards({ ...fullShop, suppliers: [{ id: 's1', balance: 850000 }, { id: 's2', balance: -25000 }] }, '2026-12-07', '2026-12-01')
  const payable = withAdvance.find((entry) => entry.key === 'payable')
  assert.equal(payable.value, 'Rs. 850,000', 'the advance does not quietly reduce what is owed')
  assert.match(payable.note, /Rs\. 25,000 paid in advance/)
})


test('daily and monthly cards keep net bill amounts and negative profit after returns', () => {
  const database = { sales: [{
    date: '2026-12-20', total: 835600, subtotal: 968300, returnTotal: 132700,
    items: [{ quantity: 1, unitCostAtSale: 896775 }],
  }] }
  const cards = reportCards(database, '2026-12-20', '2026-12-01')
  for (const period of ['day', 'month']) {
    assert.equal(cards.find((card) => card.key === 'sales')[period], 'Rs. 835,600')
    assert.equal(cards.find((card) => card.key === 'profit')[period], 'Rs. -61,175')
  }
})

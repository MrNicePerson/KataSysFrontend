import test from 'node:test'
import assert from 'node:assert/strict'
import { paidToSummary } from './paidToSummary.js'

const expenses = [
  { id: 'a', paidTo: 'riaz ', amount: 5000, date: '2026-12-10' },
  { id: 'b', paidTo: '', amount: 90000, date: '2026-12-11' },
  { id: 'c', paidTo: 'BC', amount: 10000, date: '2026-12-27' },
  { id: 'd', paidTo: 'Riaz', amount: 20000, date: '2026-12-28', createdAt: '2026-12-28T08:00:00.000Z' },
  { id: 'e', paidTo: ' Riaz', amount: 700, date: '2026-12-28', createdAt: '2026-12-28T09:00:00.000Z' },
  { id: 'f', paidTo: 'Ali  Khan', amount: 300, date: '2026-12-01' },
  { id: 'g', paidTo: 'ali khan', amount: 200, date: '2026-11-30' },
  { id: 'h', amount: 40, date: '2026-12-02' },
]

test('expenses are grouped by who was paid, whatever the capitals and spaces', () => {
  const groups = paidToSummary(expenses)
  assert.deepEqual(groups.map(({ name, total, lastDate, entries }) => [name, total, lastDate, entries.length]), [
    ['Riaz', 25700, '2026-12-28', 3],
    ['BC', 10000, '2026-12-27', 1],
    ['Ali Khan', 500, '2026-12-01', 2],
    ['', 90040, '2026-12-11', 2],
  ])
})

test('each name lists its entries newest first', () => {
  assert.deepEqual(paidToSummary(expenses)[0].entries.map(({ id }) => id), ['e', 'd', 'a'])
})

test('the groups add up to every expense, including those without a name', () => {
  const total = expenses.reduce((sum, entry) => sum + entry.amount, 0)
  assert.equal(paidToSummary(expenses).reduce((sum, group) => sum + group.total, 0), total)
  assert.deepEqual(paidToSummary([]), [])
})

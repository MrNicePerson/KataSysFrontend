import assert from 'node:assert/strict'
import test from 'node:test'
import { billBackdate, earliestBillDate, shiftDate } from './billBackdate.js'

const today = '2027-01-02'

test('only a real earlier day counts as an old bill date', () => {
  assert.equal(billBackdate('2026-12-30', today), '2026-12-30')
  for (const value of ['', null, undefined, today, '2027-01-03']) assert.equal(billBackdate(value, today), '')
  assert.equal(billBackdate('2026-12-30', ''), '')
})

test('a year still being typed, or mistyped, is not taken as the bill date', () => {
  for (const value of ['0002-12-30', '0202-12-30', '2016-12-30']) assert.equal(billBackdate(value, today), '')
  assert.equal(billBackdate(earliestBillDate(today), today), '2026-01-02')
})

test('the previous day crosses months and years', () => {
  assert.equal(shiftDate('2027-01-01', -1), '2026-12-31')
  assert.equal(shiftDate('2028-03-01', -1), '2028-02-29')
})

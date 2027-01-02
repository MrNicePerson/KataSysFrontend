export function shiftDate(date, days) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

// The server refuses anything older as a slip in the year.
export const earliestBillDate = (today) => `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`

// The chosen day when bills are being entered for an earlier date, '' when they belong to today.
export function billBackdate(value, today) {
  if (!today || !/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return ''
  return value < today && value >= earliestBillDate(today) ? value : ''
}

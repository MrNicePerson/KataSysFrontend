const nameKey = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase()
const newestFirst = (a, b) => String(b.date || '').localeCompare(String(a.date || ''))
  || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))

// Groups expenses by who was paid. Names are typed by hand, so capitals and stray spaces do
// not split one person in two. Expenses saved without a name stay together under the empty
// key, last in the list, so the groups always add up to the full expense total.
export function paidToSummary(expenses = []) {
  const groups = new Map()
  for (const entry of [...expenses].sort(newestFirst)) {
    const key = nameKey(entry.paidTo)
    if (!groups.has(key)) groups.set(key, { key, name: String(entry.paidTo || '').trim().replace(/\s+/g, ' '), total: 0, lastDate: String(entry.date || '').slice(0, 10), entries: [] })
    const group = groups.get(key)
    group.total += Number(entry.amount || 0)
    group.entries.push(entry)
  }
  return [...groups.values()].sort((a, b) => Number(!a.key) - Number(!b.key) || b.total - a.total || a.name.localeCompare(b.name))
}

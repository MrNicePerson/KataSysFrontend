import { useState } from 'react'
import FormDialog from '../../components/FormDialog/FormDialog.jsx'
import PaidToModal from '../../components/PaidToModal/PaidToModal.jsx'
import { localDateString } from '../../data/businessLogic.js'

const categoryOptions = [
  { value: 'Shop expense', label: 'Shop expense' },
  { value: 'Personal withdrawal', label: 'Personal withdrawal' },
  { value: 'Utilities', label: 'Utilities' },
  { value: 'Rent', label: 'Rent' },
  { value: 'Salaries', label: 'Salaries' },
  { value: 'Transport', label: 'Transport' },
  { value: 'Repairs', label: 'Repairs' },
  { value: 'Tea / Food', label: 'Tea / Food' },
  { value: 'Misc', label: 'Misc' },
]
const methodOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank transfer' },
]

export default function ShopExpenses({ expenses = [], financeEntries = [], onCreate, onUpdate }) {
  const entries = [...expenses, ...financeEntries]
  // Capital and transfers share this list but are kept apart from expenses, so only a row
  // that came from the expense ledger can be corrected here.
  const editableIds = new Set(onUpdate ? expenses.map((entry) => entry.id) : [])
  const [isAddingExpense, setAddingExpense] = useState(false)
  const [editingExpense, setEditingExpense] = useState(null)
  const [isPaidToOpen, setPaidToOpen] = useState(false)
  const today = localDateString()
  const todayDate = new Date(`${today}T00:00:00`)
  const dayOfWeek = todayDate.getDay() || 7
  const weekStartDate = new Date(todayDate)
  weekStartDate.setDate(todayDate.getDate() - dayOfWeek + 1)
  const weekStart = localDateString(weekStartDate)
  const monthStart = `${today.slice(0, 7)}-01`

  const [filterMode, setFilterMode] = useState('all')
  const [customFrom, setCustomFrom] = useState(today)
  const [customTo, setCustomTo] = useState(today)

  const activeRange = (() => {
    if (filterMode === 'today') return { from: today, to: today }
    if (filterMode === 'week') return { from: weekStart, to: today }
    if (filterMode === 'month') return { from: monthStart, to: today }
    if (filterMode === 'custom') {
      const from = customFrom || customTo || today
      const to = customTo || customFrom || today
      return from <= to ? { from, to } : { from: to, to: from }
    }
    return null
  })()

  const inRange = (entry) => {
    if (!activeRange) return true
    const date = String(entry.date || '').slice(0, 10)
    return date >= activeRange.from && date <= activeRange.to
  }

  const visibleEntries = entries
    .filter(inRange)
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))

  const expenseEntries = entries.filter((entry) => ['expense', 'drawing', 'family-drawing'].includes(entry.type) || Boolean(entry.category))
  const expenseTotalFor = (from, to) => expenseEntries.reduce((sum, entry) => {
    const date = String(entry.date || '').slice(0, 10)
    return date >= from && date <= to ? sum + Number(entry.amount || 0) : sum
  }, 0)
  const periodStats = [
    ['Today’s expenses', expenseTotalFor(today, today)],
    ['This week', expenseTotalFor(weekStart, today)],
    ['This month', expenseTotalFor(monthStart, today)],
  ]
  const total = visibleEntries.reduce((sum, entry) => sum + Number(entry.amount || 0), 0)
  const withdrawals = visibleEntries.filter((entry) => entry.category === 'Personal withdrawal').reduce((sum, entry) => sum + Number(entry.amount || 0), 0)
  const cashExpenses = visibleEntries.filter((entry) => entry.method === 'cash').reduce((sum, entry) => sum + Number(entry.amount || 0), 0)
  const stats = [
    ['Expenses & finance', `Rs. ${Math.round(total).toLocaleString()}`],
    ['Personal withdrawals', `Rs. ${Math.round(withdrawals).toLocaleString()}`],
    ['Cash expenses', `Rs. ${Math.round(cashExpenses).toLocaleString()}`],
    ['Entries', visibleEntries.length.toString()],
  ]

  const filterButtons = [
    { key: 'all', label: 'All' },
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This week' },
    { key: 'month', label: 'This month' },
    { key: 'custom', label: 'Custom' },
  ]

  const addExpense = async (expense) => {
    const created = await onCreate?.({ ...expense, method: String(expense.method).toLowerCase() })
    if (!created) return null
    setAddingExpense(false)
    return created
  }

  const updateExpense = async (changes) => {
    const saved = await onUpdate?.(editingExpense.id, changes)
    if (!saved) return null
    setEditingExpense(null)
    return saved
  }

  return (
    <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 lg:py-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <div>
          <p className="text-[#70847b] text-xs sm:text-[13px] font-bold tracking-[3px] uppercase mb-1">
            YOUR WHOLESALE WORKSPACE
          </p>
          <h1 className="text-[#173b32] text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Shop expenses
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#718078]">
            Daily expenses and personal withdrawals in one simple list.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="h-11 sm:h-12 px-5 rounded-xl border border-[#155b4b] bg-white hover:bg-[#f6f8f1] text-[#155b4b] text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap active:scale-98"
            type="button"
            aria-haspopup="dialog"
            onClick={() => setPaidToOpen(true)}
          >
            Paid to
          </button>
          <button
            className="h-11 sm:h-12 px-5 rounded-xl bg-[#155b4b] hover:bg-[#104b3e] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer whitespace-nowrap active:scale-98"
            type="button"
            onClick={() => setAddingExpense(true)}
          >
            + Add expense
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 my-6">
        {periodStats.map(([label, value]) => <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#e2e6df] shadow-panel flex flex-col gap-1" key={label}>
          <span className="text-xs sm:text-sm font-medium text-[#718078]">{label}</span>
          <strong className="text-lg sm:text-xl lg:text-2xl font-bold text-[#173b32]">Rs. {Math.round(Number(value)).toLocaleString()}</strong>
        </div>)}
      </div>

      <div className="my-6 p-4 sm:p-5 rounded-2xl bg-white border border-[#e2e6df] shadow-panel flex flex-col gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs sm:text-sm font-semibold text-[#718078] mr-1">Filter:</span>
          {filterButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setFilterMode(btn.key)}
              className={`px-3 h-9 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                filterMode === btn.key
                  ? 'bg-[#155b4b] text-white border-[#155b4b]'
                  : 'bg-white text-[#173b32] border-[#dfe4dc] hover:bg-[#f6f8f1]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
        {filterMode === 'custom' && (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#173b32]">
              <span>From</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-10 px-3 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#173b32]">
              <span>To</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-10 px-3 rounded-xl border border-[#dfe4dc] bg-white text-sm text-[#173b32] focus:outline-none focus:border-[#155b4b]"
              />
            </label>
            <button
              type="button"
              onClick={() => { setCustomFrom(today); setCustomTo(today) }}
              className="h-10 px-3 rounded-xl border border-[#dfe4dc] text-xs font-semibold text-[#12332d] hover:bg-[#f6f8f1] cursor-pointer"
            >
              Today only
            </button>
          </div>
        )}
        {activeRange && (
          <p className="text-xs text-[#718078]">
            Showing <strong className="text-[#173b32]">{visibleEntries.length}</strong> entries from <strong className="text-[#173b32]">{activeRange.from}</strong> to <strong className="text-[#173b32]">{activeRange.to}</strong>.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 my-6">
        {stats.map(([label, value]) => (
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#e2e6df] shadow-panel flex flex-col gap-1" key={label}>
            <span className="text-xs sm:text-sm font-medium text-[#718078]">{label}</span>
            <strong className="text-lg sm:text-xl lg:text-2xl font-bold text-[#173b32]">{value}</strong>
          </div>
        ))}
      </div>

      <div className="w-full overflow-x-auto rounded-2xl border border-[#e2e6df] bg-white shadow-panel">
        <table className="w-full text-left text-xs sm:text-sm min-w-[650px]">
          <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">Date</th>
              <th className="px-4 sm:px-6 py-3.5">Category</th>
              <th className="px-4 sm:px-6 py-3.5">Paid to</th>
              <th className="px-4 sm:px-6 py-3.5">Description</th>
              <th className="px-4 sm:px-6 py-3.5">Method</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">Amount</th>
              {onUpdate && <th className="px-4 sm:px-6 py-3.5 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0eb]">
            {visibleEntries.length ? (
              visibleEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#f8faf7]">
                  <td className="px-4 sm:px-6 py-4 text-[#718078]">{entry.date}</td>
                  <td className="px-4 sm:px-6 py-4 font-semibold text-[#173b32]">{entry.category || entry.type}</td>
                  <td className="px-4 sm:px-6 py-4 font-medium">{entry.paidTo || '—'}</td>
                  <td className="px-4 sm:px-6 py-4 text-[#718078]">{entry.description || '—'}</td>
                  <td className="px-4 sm:px-6 py-4 capitalize">{entry.method}</td>
                  <td className="px-4 sm:px-6 py-4 text-right font-bold text-[#155b4b]">
                    Rs. {Math.round(Number(entry.amount || 0)).toLocaleString()}
                  </td>
                  {onUpdate && (
                    <td className="px-4 sm:px-6 py-4 text-right">
                      {editableIds.has(entry.id) && (
                        <button
                          type="button"
                          aria-label={`Edit ${entry.category || 'expense'} of Rs. ${Math.round(Number(entry.amount || 0)).toLocaleString()} on ${entry.date}`}
                          onClick={() => setEditingExpense(entry)}
                          className="h-9 px-3 rounded-lg border border-[#dfe4dc] bg-white text-xs font-semibold text-[#155b4b] hover:bg-[#f6f8f1] cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={onUpdate ? 7 : 6} className="px-4 sm:px-6 py-8 text-center text-[#718078]">
                  No entries for this date range.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isPaidToOpen && <PaidToModal expenses={expenses.filter(inRange)} range={activeRange} onClose={() => setPaidToOpen(false)} />}

      {isAddingExpense && (
        <FormDialog
          title="Add expense"
          fields={[
            { name: 'date', label: 'Date', type: 'date', defaultValue: localDateString() },
            {
              name: 'type',
              label: 'Entry type',
              options: [
                { value: 'expense', label: 'Shop expense' },
                { value: 'drawing', label: 'Personal drawing' },
                { value: 'family-drawing', label: 'Family drawing' },
                { value: 'capital', label: 'Capital' },
                { value: 'transfer', label: 'Account transfer' },
              ],
            },
            {
              name: 'category',
              label: 'Category',
              freeform: true,
              placeholder: 'Type a new category or pick one',
              options: categoryOptions,
            },
            { name: 'paidTo', label: 'Paid to', required: false },
            {
              name: 'method',
              label: 'Payment method',
              options: methodOptions,
            },
            { name: 'amount', label: 'Amount', type: 'number', min: '1' },
            { name: 'description', label: 'Description', required: false },
            { name: 'fromAccount', label: 'From account (transfers)', required: false },
            { name: 'toAccount', label: 'To account (transfers)', required: false },
          ]}
          onClose={() => setAddingExpense(false)}
          onSave={addExpense}
        />
      )}

      {editingExpense && (
        <FormDialog
          title="Edit expense"
          fields={[
            { name: 'amount', label: 'Amount', type: 'number', min: '0.01', step: 'any', defaultValue: editingExpense.amount },
            { name: 'date', label: 'Date', type: 'date', defaultValue: String(editingExpense.date || '').slice(0, 10) },
            {
              name: 'category',
              label: 'Category',
              freeform: true,
              placeholder: 'Type a new category or pick one',
              defaultValue: editingExpense.category || '',
              options: categoryOptions,
            },
            { name: 'paidTo', label: 'Paid to', required: false, defaultValue: editingExpense.paidTo || '' },
            {
              name: 'method',
              label: 'Payment method',
              defaultValue: editingExpense.method || 'cash',
              options: editingExpense.method === 'cheque' ? [...methodOptions, { value: 'cheque', label: 'Cheque' }] : methodOptions,
            },
            { name: 'description', label: 'Description', required: false, defaultValue: editingExpense.description || '' },
          ]}
          onClose={() => setEditingExpense(null)}
          onSave={updateExpense}
        />
      )}
    </main>
  )
}

import { useEffect, useRef, useState } from 'react'
import { paidToSummary } from '../../data/paidToSummary.js'
import { useKeyboardScope } from '../../keyboard/useKeyboardScope.js'

const money = (value) => `Rs. ${Math.round(Number(value || 0)).toLocaleString()}`
const weekday = (date) => {
  const day = new Date(`${String(date || '').slice(0, 10)}T00:00:00`)
  return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString('en-US', { weekday: 'long' })
}
const cell = 'px-2.5 sm:px-4 py-3'
// A phone has no room for these columns beside the amount, so there they sit under the category.
const wideCell = `hidden sm:table-cell ${cell}`

export default function PaidToModal({ expenses = [], range = null, onClose }) {
  const groups = paidToSummary(expenses)
  // The unnamed group's key is an empty string, so "nothing chosen" has to be null.
  const [selectedKey, setSelectedKey] = useState(null)
  const lastKeyRef = useRef(null)
  const selected = selectedKey === null ? null : groups.find((group) => group.key === selectedKey) || null
  const showList = () => setSelectedKey(null)
  const keyboard = useKeyboardScope({ onEscape: selected ? showList : onClose, trapFocus: true })

  useEffect(() => {
    const opener = document.activeElement
    return () => { if (opener?.isConnected) opener.focus() }
  }, [])

  // Changing view removes the button that was pressed. Focus follows to the new view, and
  // back to the same name afterwards, so the keyboard never drops out of the dialog.
  useEffect(() => {
    const scope = keyboard.ref.current
    if (!scope) return
    const names = [...scope.querySelectorAll('[data-paid-to]')]
    const target = selected
      ? scope.querySelector('[data-back]')
      : names.find((button) => button.dataset.paidTo === lastKeyRef.current) || names[0] || scope.querySelector('button')
    target?.focus()
    if (selected) scope.scrollTop = 0
  }, [selectedKey])

  const openGroup = (key) => {
    lastKeyRef.current = key
    setSelectedKey(key)
  }

  const total = groups.reduce((sum, group) => sum + group.total, 0)
  const groupName = (group) => group.key
    ? <span key="name" data-no-translate>{group.name}</span>
    : <span key="unnamed" className="italic">Name not entered</span>

  return (
    <div
      className="fixed inset-0 z-50 bg-[#203832]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <section
        ref={keyboard.ref}
        onKeyDown={keyboard.onKeyDown}
        className="w-full max-w-3xl p-5 sm:p-7 rounded-2xl bg-white border border-[#e2e6df] shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="paid-to-title"
      >
        <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-[#edf0eb]">
          <div className="flex items-center gap-3 min-w-0">
            {selected && (
              <button
                type="button"
                data-back
                onClick={showList}
                className="h-9 px-3 rounded-lg border border-[#dfe4dc] bg-white text-xs font-semibold text-[#155b4b] hover:bg-[#f6f8f1] cursor-pointer whitespace-nowrap"
              >
                Back
              </button>
            )}
            <div className="min-w-0">
              <h2 id="paid-to-title" className="text-[#173b32] text-xl font-bold break-words">
                {selected ? groupName(selected) : <span key="title">Paid to</span>}
              </h2>
              <p className="text-xs text-[#718078] mt-0.5">
                {range ? <span dir="ltr">{range.from === range.to ? range.from : `${range.from} – ${range.to}`}</span> : <span>All dates</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="w-8 h-8 shrink-0 grid place-items-center rounded-lg text-2xl text-[#718078] hover:bg-[#f6f8f1] cursor-pointer"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {selected ? (
          <div key="details" className="overflow-x-auto rounded-xl border border-[#e2e6df]">
            <table className="w-full text-left rtl:text-right text-xs sm:text-sm text-[#12332d]">
              <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
                <tr>
                  <th className={cell}>Date</th>
                  <th className={cell}>Category</th>
                  <th className={wideCell}>Description</th>
                  <th className={wideCell}>Method</th>
                  <th className={`${cell} text-end`}>Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0eb]">
                {selected.entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#f8faf7]">
                    <td className={`${cell} whitespace-nowrap`}>
                      <span className="block font-semibold text-[#173b32]">{String(entry.date || '').slice(0, 10)}</span>
                      <span className="block text-[11px] text-[#718078]">{weekday(entry.date)}</span>
                    </td>
                    <td className={cell}>
                      <span className="block">{entry.category || 'Other'}</span>
                      <span className="sm:hidden block text-[11px] text-[#718078]">
                        {entry.description && <span className="block" data-no-translate>{entry.description}</span>}
                        <span className="block capitalize">{entry.method}</span>
                      </span>
                    </td>
                    <td className={`${wideCell} text-[#718078]`} data-no-translate>{entry.description || '—'}</td>
                    <td className={`${wideCell} capitalize`}>{entry.method}</td>
                    <td className={`${cell} text-end font-bold text-[#155b4b] whitespace-nowrap`}>{money(entry.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#f7faf5] border-t border-[#e2e6df]">
                <tr className="font-bold text-[#173b32]">
                  <td className={cell} colSpan={2}>Total</td>
                  <td className={wideCell} colSpan={2} />
                  <td className={`${cell} text-end whitespace-nowrap`}>{money(selected.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : groups.length ? (
          <div key="names" className="overflow-x-auto rounded-xl border border-[#e2e6df]">
            <table className="w-full text-left rtl:text-right text-xs sm:text-sm text-[#12332d]">
              <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
                <tr>
                  <th className={cell}>Name</th>
                  <th className={cell}>Entries</th>
                  <th className={cell}>Last paid</th>
                  <th className={`${cell} text-end`}>Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0eb]">
                {groups.map((group) => (
                  <tr key={group.key} className="hover:bg-[#f8faf7] cursor-pointer" onClick={() => openGroup(group.key)}>
                    <td className={cell}>
                      <button type="button" data-paid-to={group.key} className="text-start font-semibold text-[#155b4b] underline underline-offset-2 cursor-pointer">
                        {groupName(group)}
                      </button>
                    </td>
                    <td className={cell}>{group.entries.length}</td>
                    <td className={`${cell} text-[#718078] whitespace-nowrap`}>{group.lastDate}</td>
                    <td className={`${cell} text-end font-bold text-[#155b4b] whitespace-nowrap`}>{money(group.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#f7faf5] border-t border-[#e2e6df]">
                <tr className="font-bold text-[#173b32]">
                  <td className={cell}>Total</td>
                  <td className={cell}>{expenses.length}</td>
                  <td className={cell} />
                  <td className={`${cell} text-end whitespace-nowrap`}>{money(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-[#718078] text-sm">No entries for this date range.</p>
        )}
      </section>
    </div>
  )
}

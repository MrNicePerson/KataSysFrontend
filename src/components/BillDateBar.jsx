import { useEffect, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { billBackdate, earliestBillDate } from '../data/billBackdate.js'
import { formatDmyDate } from '../data/dateDmy.js'

export function BillDateInput({ today, backdate, onChange }) {
  const value = backdate || today
  // What is in the box while a date is being typed; it only becomes the bill date once it is one.
  const [typed, setTyped] = useState(value)
  useEffect(() => setTyped(value), [value])
  const change = (event) => {
    const next = event.target.value
    setTyped(next)
    if (next === today || billBackdate(next, today)) onChange(billBackdate(next, today))
  }
  return (
    <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#173b32]">
      Bill date
      <input
        type="date"
        value={typed}
        min={earliestBillDate(today)}
        max={today}
        onChange={change}
        onBlur={() => setTyped(value)}
        className={`h-11 px-3.5 rounded-xl border bg-white text-sm font-normal text-[#173b32] focus:outline-none focus:border-[#155b4b] ${backdate ? 'border-amber-500' : 'border-[#dfe4dc]'}`}
      />
    </label>
  )
}

export function OldBillNotice({ backdate, dayClosed, onReset }) {
  return (
    <section role="status" className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950">
      <div className="flex items-start gap-3">
        <CalendarClock size={22} className="mt-0.5 shrink-0 text-amber-700" />
        <div>
          <p className="text-base font-bold"><span>Old bill date</span>{': '}<span data-no-translate dir="ltr">{formatDmyDate(backdate)}</span></p>
          <p className="mt-0.5 text-sm">Every bill you save now goes on this date, until you go back to today.</p>
          {dayClosed && <p className="mt-1 text-sm font-semibold">Daily Closing is already saved for this date. Cash on these bills will change its expected cash, so correct that closing afterwards.</p>}
        </div>
      </div>
      <button type="button" onClick={onReset} className="h-10 shrink-0 rounded-xl border border-amber-500 bg-white px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100">Back to today</button>
    </section>
  )
}

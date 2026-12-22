import BankReceiptReport from '../../components/ReportCards/BankReceiptReport.jsx'
import { useState } from 'react'
import ReportCards from '../../components/ReportCards/ReportCards.jsx'
import { localDateString } from '../../data/businessLogic.js'
import { hasModulePermission } from '../../permissions.js'

export default function Reports({ database, permissions = {} }) {
  const canFinancialReports = hasModulePermission(permissions, 'reports', 'financialView')
  const [today, setToday] = useState(localDateString())
  const [allTime, setAllTime] = useState(false)
  const monthStart = `${today.slice(0, 7)}-01`

  return (
    <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-12 py-6 sm:py-8 lg:py-10">
      <div className="mb-4">
        <p className="text-[#70847b] text-xs sm:text-[13px] font-bold tracking-[3px] uppercase mb-1">
          YOUR WHOLESALE WORKSPACE
        </p>
        <h1 className="text-[#173b32] text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
          Business reports
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[#718078]">
          A clear picture of how the shop is doing.
        </p>
      </div>

      {canFinancialReports && <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-[#d2e4ce] bg-white p-4">
        <label className="text-sm font-semibold text-[#173b32]">Report date
          <input type="date" value={today} onChange={(event) => { setToday(event.target.value); setAllTime(false) }} className="mt-1 block rounded-lg border border-[#cbd7ce] px-3 py-2" />
        </label>
        <button type="button" onClick={() => { setToday(localDateString()); setAllTime(false) }} className="rounded-lg border border-[#cbd7ce] px-4 py-2 text-sm">Today</button>
        <button type="button" onClick={() => setAllTime(true)} className="rounded-lg border border-[#cbd7ce] px-4 py-2 text-sm">All time</button>
      </div>}
      {!canFinancialReports && <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Financial report details are restricted for this account.</p>}

      {canFinancialReports && <BankReceiptReport key={`${today}-${allTime}`} database={database} date={today} allTime={allTime} />}
      {canFinancialReports && <ReportCards database={database} today={today} monthStart={monthStart} allTime={allTime} />}
    </main>
  )
}

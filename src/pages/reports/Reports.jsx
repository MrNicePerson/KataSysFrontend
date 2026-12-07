import ReportCards from '../../components/ReportCards/ReportCards.jsx'
import { localDateString } from '../../data/businessLogic.js'
import { hasModulePermission } from '../../permissions.js'

export default function Reports({ database, permissions = {} }) {
  const canFinancialReports = hasModulePermission(permissions, 'reports', 'financialView')
  const today = localDateString()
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

      {!canFinancialReports && <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Financial report details are restricted for this account.</p>}

      {canFinancialReports && <ReportCards database={database} today={today} monthStart={monthStart} />}
    </main>
  )
}

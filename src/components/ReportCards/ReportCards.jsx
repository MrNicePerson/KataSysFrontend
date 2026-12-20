import { useState } from 'react'
import { reportCards } from '../../data/reportCards.js'
import { inPeriod } from '../../data/reportSummary.js'

const tones = {
  green: 'border-[#d2e4ce] bg-[#f7faf5] text-[#155b4b]',
  amber: 'border-[#f0d9b5] bg-[#fdf8ef] text-[#8a5a12]',
  blue: 'border-[#d6dff1] bg-[#f6f8fd] text-[#2f4b86]',
}

const money = (value) => `Rs. ${Math.round(Number(value || 0)).toLocaleString()}`

function paymentLabel(bill) {
  const p = bill.payments || {}
  const parts = []
  if (Number(p.cash || 0) > 0) parts.push('Cash')
  if (Number(p.bank || p.bankTransfer || 0) > 0) parts.push('Bank')
  if (Number(p.cheque || 0) > 0) parts.push('Cheque')
  if (Number(bill.due || 0) > 0) parts.push('Khata')
  return parts.join(' + ') || '—'
}

function SalesDetailModal({ sales, title, onClose }) {
  const totalAmount = sales.reduce((sum, sale) => sum + Number(sale.total || 0), 0)
  return (
    <div
      className="fixed inset-0 z-50 bg-[#203832]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <section
        className="w-full max-w-2xl p-5 sm:p-7 rounded-2xl bg-white border border-[#e2e6df] shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#edf0eb]">
          <div>
            <h2 className="text-[#173b32] text-xl font-bold">{title}</h2>
            <p className="text-xs text-[#718078] mt-0.5">{sales.length} {sales.length === 1 ? 'bill' : 'bills'} · Total {money(totalAmount)}</p>
          </div>
          <button
            type="button"
            className="w-8 h-8 grid place-items-center rounded-lg text-2xl text-[#718078] hover:bg-[#f6f8f1] cursor-pointer"
            aria-label="Close"
            onClick={onClose}
          >×</button>
        </div>

        {sales.length === 0 ? (
          <p className="py-8 text-center text-[#718078] text-sm">No sales in this period.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#e2e6df]">
            <table className="w-full text-left text-xs sm:text-sm text-[#12332d] min-w-[500px]">
              <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3">Bill #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0eb]">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-[#f8faf7] transition-colors">
                    <td className="px-4 py-3 font-bold text-[#173b32] whitespace-nowrap">{sale.number || '—'}</td>
                    <td className="px-4 py-3 font-medium">{sale.customer || 'Walk-in'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#173b32]">{money(sale.total)}</td>
                    <td className="px-4 py-3 text-[#718078] text-xs">{paymentLabel(sale)}</td>
                    <td className="px-4 py-3 text-right font-medium">
                      {Number(sale.due || 0) > 0
                        ? <span className="text-red-700">{money(sale.due)}</span>
                        : <span className="text-[#c0c8c3]">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#f7faf5] border-t border-[#e2e6df]">
                <tr className="font-bold text-[#173b32]">
                  <td className="px-4 py-3" colSpan={2}>Total</td>
                  <td className="px-4 py-3 text-right">{money(totalAmount)}</td>
                  <td className="px-4 py-3"></td>
                  <td className="px-4 py-3 text-right text-red-700">
                    {money(sales.reduce((sum, sale) => sum + Number(sale.due || 0), 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default function ReportCards({ database = {}, today = '', monthStart = '' }) {
  const [salesModal, setSalesModal] = useState(null)
  const cards = reportCards(database, today, monthStart)

  const openSalesDetail = (period) => {
    const from = period === 'day' ? today : monthStart
    const to = today
    const sales = (database.sales || []).filter((sale) => inPeriod(sale, from, to))
    const title = period === 'day' ? "Today's Sales" : 'This Month\'s Sales'
    setSalesModal({ sales, title })
  }

  return (
    <>
      <section aria-label="Today and this month" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 mb-6">
        {cards.map((card) => {
          const isSales = card.key === 'sales'
          return (
            <article key={card.key} className={`rounded-2xl border p-5 sm:p-6 shadow-panel ${tones[card.tone] || tones.green}`}>
              <p className="text-[11px] font-bold uppercase tracking-[2px] opacity-70">{card.label}</p>

              {card.standing ? (
                <>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wider opacity-60">Right now</p>
                  <p className="text-2xl sm:text-3xl font-bold tabular-nums break-words">{card.value}</p>
                  <p className="mt-0.5 text-[11px] opacity-70">{card.note}</p>
                </>
              ) : (
                <>
                  <div
                    className={isSales ? 'mt-3 cursor-pointer group' : 'mt-3'}
                    onClick={isSales ? () => openSalesDetail('day') : undefined}
                    title={isSales ? 'Click to see bill details' : undefined}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">Today</p>
                    <p className={`text-2xl sm:text-3xl font-bold tabular-nums break-words ${isSales ? 'group-hover:underline underline-offset-4 decoration-current/30' : ''}`}>{card.day}</p>
                    <p className="mt-0.5 text-[11px] opacity-70">{card.dayNote}</p>
                  </div>

                  <div className={`mt-4 border-t pt-3 border-current/15 ${isSales ? 'cursor-pointer group' : ''}`}
                    onClick={isSales ? () => openSalesDetail('month') : undefined}
                    title={isSales ? 'Click to see bill details' : undefined}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">This month</p>
                    <p className={`text-lg sm:text-xl font-bold tabular-nums break-words ${isSales ? 'group-hover:underline underline-offset-4 decoration-current/30' : ''}`}>{card.month}</p>
                    <p className="mt-0.5 text-[11px] opacity-70">{card.monthNote}</p>
                  </div>
                </>
              )}

              {card.hint && <p className="mt-3 text-[11px] leading-snug opacity-60">{card.hint}</p>}
            </article>
          )
        })}
      </section>

      {salesModal && (
        <SalesDetailModal
          sales={salesModal.sales}
          title={salesModal.title}
          onClose={() => setSalesModal(null)}
        />
      )}
    </>
  )
}

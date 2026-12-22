import BankReceiptReport from './BankReceiptReport.jsx'
import { Fragment, useState } from 'react'
import { reportCards } from '../../data/reportCards.js'
import { inPeriod, periodFigures, reportBillFigures } from '../../data/reportSummary.js'

const tones = {
  green: 'border-[#d2e4ce] bg-[#f7faf5] text-[#155b4b]',
  amber: 'border-[#f0d9b5] bg-[#fdf8ef] text-[#8a5a12]',
  blue: 'border-[#d6dff1] bg-[#f6f8fd] text-[#2f4b86]',
}

const valueTones = { green: 'text-green-700', red: 'text-red-700' }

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

function ModalShell({ title, subtitle, onClose, children }) {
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
            {subtitle && <p className="text-xs text-[#718078] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="w-8 h-8 grid place-items-center rounded-lg text-2xl text-[#718078] hover:bg-[#f6f8f1] cursor-pointer"
            aria-label="Close"
            onClick={onClose}
          >×</button>
        </div>
        {children}
      </section>
    </div>
  )
}

function SalesDetailModal({ sales, billsTotal, title, onClose }) {
  const totalDue = sales.reduce((sum, sale) => sum + Number(sale.due || 0), 0)
  return (
    <ModalShell title={title} subtitle={`${sales.length} ${sales.length === 1 ? 'bill' : 'bills'} · Total ${money(billsTotal)}`} onClose={onClose}>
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
                  <td className="px-4 py-3 text-right font-semibold text-[#173b32]">{money(sale.reportFigures.total)}</td>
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
                <td className="px-4 py-3 text-right">{money(billsTotal)}</td>
                <td className="px-4 py-3"></td>
                <td className="px-4 py-3 text-right text-red-700">{money(totalDue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </ModalShell>
  )
}

function ProfitDetailModal({ sales, figures, title, onClose }) {
  const [viewBillId, setViewBillId] = useState(null)
  const productsById = new Map((figures.products || []).map((product) => [product.id, product]))
  return (
    <ModalShell title={title} subtitle={<span className={`font-semibold ${figures.billsProfit < 0 ? 'text-red-700' : 'text-green-700'}`}>{`Profit ${money(figures.billsProfit)} on ${sales.length} ${sales.length === 1 ? 'bill' : 'bills'}`}</span>} onClose={onClose}>
      {sales.length === 0 ? (
        <p className="py-8 text-center text-[#718078] text-sm">No sales in this period.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-[#e2e6df]">
            <table className="w-full text-left text-xs sm:text-sm text-[#12332d] min-w-[500px]">
              <thead className="bg-[#f7faf5] border-b border-[#e2e6df] text-[#718078] uppercase text-[11px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3">Bill #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Profit</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0eb]">
                {sales.map((sale) => {
                  const { soldAmount, cost, returnedMargin, profit } = sale.reportFigures
                  const soldItems = (sale.items || []).filter((item) => !item.isReturn)
                  const gross = soldItems.reduce((sum, item) => sum + Number(item.lineTotal ?? Number(item.quantity || 0) * Number(item.unitPrice ?? item.price ?? 0)), 0)
                  const returns = (figures.returns || []).filter((entry) => entry.saleId === sale.id)
                  return (
                    <Fragment key={sale.id}>
                    <tr className="hover:bg-[#f8faf7] transition-colors">
                      <td className="px-4 py-3 font-bold text-[#173b32] whitespace-nowrap">{sale.number || '—'}</td>
                      <td className="px-4 py-3 font-medium">{sale.customer || 'Walk-in'}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${profit < 0 ? 'text-red-700' : 'text-green-700'}`}>{money(profit)}</td>
                      <td className="px-4 py-3 text-right"><button type="button" aria-expanded={viewBillId === sale.id} onClick={() => setViewBillId(viewBillId === sale.id ? null : sale.id)} className="rounded-lg border border-[#cbd7ce] px-3 py-1 font-semibold text-[#155b4b]">{viewBillId === sale.id ? 'Hide' : 'View'}</button></td>
                    </tr>
                    {viewBillId === sale.id && <tr><td colSpan={4} className="bg-[#f7faf5] px-4 py-4 text-xs text-[#173b32]">
                      <div className="space-y-1">
                        {soldItems.map((item, index) => {
                          const quantity = Number(item.quantity || 0)
                          const lineSale = Number(item.lineTotal ?? quantity * Number(item.unitPrice ?? item.price ?? 0))
                          const unitCost = Number(item.unitCostAtSale || 0) || Number(productsById.get(item.productId)?.averageCost || 0)
                          const lineCost = quantity * unitCost
                          return <p key={item.lineId || index}>{item.name || productsById.get(item.productId)?.name || 'Item'}: {quantity} × sale {money(quantity ? lineSale / quantity : 0)} = {money(lineSale)}; cost {quantity} × {money(unitCost)} = {money(lineCost)}; difference {money(lineSale - lineCost)}</p>
                        })}
                        <p>Sold items {money(gross)} − discount {money(sale.discount)} = {money(soldAmount)}</p>
                        <p>{money(soldAmount)} − goods cost {money(cost)}{returnedMargin ? ` − original bill return margin ${money(returnedMargin)}` : ''} = <strong>{money(profit)} profit</strong></p>
                        {returns.map((entry) => {
                          const originalItem = soldItems.find((item) => entry.lineId ? item.lineId === entry.lineId : item.productId === entry.productId)
                          const unitCost = Number(entry.unitCostAtSale || originalItem?.unitCostAtSale || productsById.get(entry.productId)?.averageCost || 0)
                          return <p key={entry.id || `${entry.lineId}-${entry.amount}`}>Returned {entry.itemName || originalItem?.name || 'item'}: refund {money(entry.amount)} − returned cost {money(Number(entry.quantity || 0) * unitCost)} = {money(Number(entry.amount || 0) - Number(entry.quantity || 0) * unitCost)} margin adjusted on this original bill.</p>
                        })}
                      </div>
                    </td></tr>}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot className="bg-[#f7faf5] border-t border-[#e2e6df]">
                <tr className="font-bold text-[#173b32]">
                  <td className="px-4 py-3" colSpan={2}>Total profit</td>
                  <td className={`px-4 py-3 text-right ${figures.billsProfit < 0 ? 'text-red-700' : 'text-green-700'}`}>{money(figures.billsProfit)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-[#718078] leading-snug">
            Profit for each bill is calculated from its sold items and their cost.
          </p>
        </>
      )}
    </ModalShell>
  )
}

function ExpensesDetailModal({ expenses, title, onClose }) {
  const totalAmount = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)
  return (
    <ModalShell title={title} subtitle={`${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'} · Total ${money(totalAmount)}`} onClose={onClose}>
      {expenses.length === 0 ? (
        <p className="py-8 text-center text-[#718078] text-sm">No expenses in this period.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#e2e6df]">
          <table className="w-full text-left text-xs sm:text-sm text-[#12332d] min-w-[400px]">
            <thead className="bg-[#fdf8ef] border-b border-[#f0d9b5] text-[#8a5a12] uppercase text-[11px] font-bold tracking-wider">
              <tr>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Paid to</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0eb]">
              {expenses.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#fefcf7] transition-colors">
                  <td className="px-4 py-3 font-bold text-[#8a5a12] whitespace-nowrap">{entry.category || 'Other'}</td>
                  <td className="px-4 py-3 font-medium text-[#12332d]">{entry.description || '—'}</td>
                  <td className="px-4 py-3 text-[#718078]">{entry.paidTo || '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-[#8a5a12]">{money(entry.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#fdf8ef] border-t border-[#f0d9b5]">
              <tr className="font-bold text-[#8a5a12]">
                <td className="px-4 py-3" colSpan={3}>Total</td>
                <td className="px-4 py-3 text-right">{money(totalAmount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </ModalShell>
  )
}

export default function ReportCards({ database = {}, today = '', monthStart = '', allTime = false }) {
  const [detailModal, setDetailModal] = useState(null)
  const cards = reportCards(database, allTime ? '' : today, allTime ? '' : monthStart)

  const openDetail = (cardKey, period) => {
    const from = allTime ? '' : period === 'day' ? today : monthStart
    const to = allTime ? '' : today
    if (cardKey === 'sales') {
      const sales = (database.sales || []).filter((sale) => inPeriod(sale, from, to))
        .map((sale) => ({ ...sale, reportFigures: reportBillFigures(sale, database.products || [], database.returns || []) }))
      const figures = periodFigures(database, from, to)
      const title = allTime ? 'All Sales' : period === 'day' ? "Selected Day's Sales" : 'Selected Month\'s Sales'
      setDetailModal({ type: 'sales', sales, billsTotal: figures.billsTotal, title })
    } else if (cardKey === 'profit') {
      const sales = (database.sales || []).filter((sale) => inPeriod(sale, from, to))
        .map((sale) => ({ ...sale, reportFigures: reportBillFigures(sale, database.products || []) }))
      const figures = { ...periodFigures(database, from, to), products: database.products || [], returns: database.returns || [] }
      const title = allTime ? 'All Profit' : period === 'day' ? "Selected Day's Profit" : 'Selected Month\'s Profit'
      setDetailModal({ type: 'profit', sales, figures, title })
    } else if (cardKey === 'expenses') {
      const expenses = (database.expenses || []).filter((entry) => inPeriod(entry, from, to))
      const title = allTime ? 'All Expenses' : period === 'day' ? "Selected Day's Expenses" : 'Selected Month\'s Expenses'
      setDetailModal({ type: 'expenses', expenses, title })
    }
  }

  const clickable = (cardKey) => cardKey === 'sales' || cardKey === 'profit' || cardKey === 'expenses'

  return (
    <>
      <section aria-label="Today and this month" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 mb-6">
        <BankReceiptReport key={`${today}-${allTime}`} database={database} date={today} allTime={allTime} />
        {cards.map((card) => {
          const isClickable = clickable(card.key)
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
                    className={isClickable ? 'mt-3 cursor-pointer group' : 'mt-3'}
                    onClick={isClickable ? () => openDetail(card.key, 'day') : undefined}
                    title={isClickable ? 'Click to see details' : undefined}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">{allTime ? 'All time' : 'Selected day'}</p>
                    <p className={`text-2xl sm:text-3xl font-bold tabular-nums break-words ${valueTones[card.dayTone] || ''} ${isClickable ? 'group-hover:underline underline-offset-4 decoration-current/30' : ''}`}>{card.day}</p>
                    <p className="mt-0.5 text-[11px] opacity-70">{card.dayNote}</p>
                  </div>

                  {!allTime && <div className={`mt-4 border-t pt-3 border-current/15 ${isClickable ? 'cursor-pointer group' : ''}`}
                    onClick={isClickable ? () => openDetail(card.key, 'month') : undefined}
                    title={isClickable ? 'Click to see details' : undefined}
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">Selected month</p>
                    <p className={`text-lg sm:text-xl font-bold tabular-nums break-words ${valueTones[card.monthTone] || ''} ${isClickable ? 'group-hover:underline underline-offset-4 decoration-current/30' : ''}`}>{card.month}</p>
                    <p className="mt-0.5 text-[11px] opacity-70">{card.monthNote}</p>
                  </div>}
                </>
              )}

              {card.hint && <p className="mt-3 text-[11px] leading-snug opacity-60">{card.hint}</p>}
            </article>
          )
        })}
      </section>

      {detailModal?.type === 'sales' && (
        <SalesDetailModal
          sales={detailModal.sales}
          billsTotal={detailModal.billsTotal}
          title={detailModal.title}
          onClose={() => setDetailModal(null)}
        />
      )}

      {detailModal?.type === 'profit' && (
        <ProfitDetailModal
          sales={detailModal.sales}
          figures={detailModal.figures}
          title={detailModal.title}
          onClose={() => setDetailModal(null)}
        />
      )}

      {detailModal?.type === 'expenses' && (
        <ExpensesDetailModal
          expenses={detailModal.expenses}
          title={detailModal.title}
          onClose={() => setDetailModal(null)}
        />
      )}
    </>
  )
}

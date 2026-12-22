import { useState } from 'react'
import { X } from 'lucide-react'
import { BANK_OPTIONS } from '../Payment/Payment.jsx'
import { dailyBankReceipts } from '../../data/dailyBankReceipts.js'

export default function BankReceiptReport({ database, date, allTime }) {
  const [bankModal, setBankModal] = useState(null)
  const names = BANK_OPTIONS.map(bank => bank.name)
  const monthStart = `${date.slice(0, 7)}-01`
  const dayReceipts = dailyBankReceipts(database, allTime ? null : date, names)
  const monthReceipts = dailyBankReceipts(database, date, names, monthStart)
  const bankReceipts = bankModal?.period === 'month' ? monthReceipts : dayReceipts
  const periodLabel = allTime ? 'All time' : bankModal?.period === 'month' ? `${monthStart} to ${date}` : date
  const receiptRows = [...bankReceipts.accounts, ...(bankReceipts.unassigned ? [{ name: 'Bank not specified', amount: bankReceipts.unassigned, entries: bankReceipts.unassignedEntries }] : [])]
  const selectedBank = receiptRows.find(row => row.name === bankModal?.name)
  const formatMoney = value => `Rs. ${Math.round(Number(value || 0)).toLocaleString()}`
  return <>
    <article className="rounded-2xl border border-[#d2e4ce] bg-[#f7faf5] p-5 sm:p-6 shadow-panel text-[#155b4b]">
      <p className="text-[11px] font-bold uppercase tracking-[2px] opacity-70">Amount sent to bank</p>
      <button type="button" onClick={() => setBankModal({ period: 'day' })} className="mt-3 block w-full text-left cursor-pointer group">
        <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">{allTime ? 'All time' : 'Selected day'}</p>
        <p className="text-2xl sm:text-3xl font-bold tabular-nums break-words group-hover:underline underline-offset-4 decoration-current/30">{formatMoney(dayReceipts.total)}</p>
        <p className="mt-0.5 text-[11px] opacity-70">View banks and payment details</p>
      </button>
      {!allTime && <button type="button" onClick={() => setBankModal({ period: 'month' })} className="mt-4 block w-full border-t pt-3 border-current/15 text-left cursor-pointer group">
        <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">Selected month</p>
        <p className="text-lg sm:text-xl font-bold tabular-nums break-words group-hover:underline underline-offset-4 decoration-current/30">{formatMoney(monthReceipts.total)}</p>
        <p className="mt-0.5 text-[11px] opacity-70">View banks and payment details</p>
      </button>}
    </article>
      {bankModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setBankModal(null) }}>
        <section role="dialog" aria-modal="true" aria-label={bankModal.name ? `${bankModal.name} receipt details` : 'Amount sent to bank'} className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
          <div className="flex items-start justify-between gap-4"><div><h2 className="text-lg font-bold">{bankModal.name || 'Amount sent to bank'}</h2><p className="text-sm text-[#718078]">{periodLabel} · {bankModal.name ? formatMoney(selectedBank?.amount) : formatMoney(bankReceipts.total)}</p></div><button type="button" aria-label="Close bank details" onClick={() => setBankModal(null)} className="rounded p-1 hover:bg-[#edf5ee]"><X size={20} /></button></div>
          {bankModal.name ? <><button type="button" onClick={() => setBankModal({ period: bankModal.period })} className="mt-4 text-sm font-semibold text-emerald-800 hover:underline">← All banks</button><div className="mt-3 divide-y divide-[#edf0eb]">{selectedBank?.entries.length ? selectedBank.entries.map((entry, index) => <div key={`${entry.id}-${index}`} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><div><strong>{entry.type}</strong><p className="text-[#52645c]">{entry.party} · {entry.reference}</p>{entry.note && <p className="text-xs text-[#718078]">{entry.note}</p>}</div><strong>{formatMoney(entry.amount)}</strong></div>) : <p className="py-5 text-sm text-[#718078]">No receipts recorded for this bank.</p>}</div></> : <div className="mt-5 divide-y divide-[#edf0eb]">{receiptRows.map(row => <button key={row.name} type="button" onClick={() => setBankModal({ period: bankModal.period, name: row.name })} className="flex w-full justify-between gap-3 py-3 text-left text-sm hover:text-emerald-800"><span>{row.name} <small className="block text-[#718078]">{row.entries.length} receipt(s)</small></span><strong>{formatMoney(row.amount)} →</strong></button>)}</div>}
        </section>
      </div>}
  </>
}

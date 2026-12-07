import { reportCards } from '../../data/reportCards.js'

const tones = {
  green: 'border-[#d2e4ce] bg-[#f7faf5] text-[#155b4b]',
  amber: 'border-[#f0d9b5] bg-[#fdf8ef] text-[#8a5a12]',
  blue: 'border-[#d6dff1] bg-[#f6f8fd] text-[#2f4b86]',
}

export default function ReportCards({ database = {}, today = '', monthStart = '' }) {
  const cards = reportCards(database, today, monthStart)
  return (
    <section aria-label="Today and this month" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 mb-6">
      {cards.map((card) => (
        <article key={card.key} className={`rounded-2xl border p-5 sm:p-6 shadow-panel ${tones[card.tone] || tones.green}`}>
          <p className="text-[11px] font-bold uppercase tracking-[2px] opacity-70">{card.label}</p>

          {card.standing ? (
            // A balance has no day and no month: showing it under "Today" would read as
            // money that moved today, which it is not.
            <>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-wider opacity-60">Right now</p>
              <p className="text-2xl sm:text-3xl font-bold tabular-nums break-words">{card.value}</p>
              <p className="mt-0.5 text-[11px] opacity-70">{card.note}</p>
            </>
          ) : (
            <>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-wider opacity-60">Today</p>
              <p className="text-2xl sm:text-3xl font-bold tabular-nums break-words">{card.day}</p>
              <p className="mt-0.5 text-[11px] opacity-70">{card.dayNote}</p>

              <div className="mt-4 border-t pt-3 border-current/15">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">This month</p>
                <p className="text-lg sm:text-xl font-bold tabular-nums break-words">{card.month}</p>
                <p className="mt-0.5 text-[11px] opacity-70">{card.monthNote}</p>
              </div>
            </>
          )}

          {card.hint && <p className="mt-3 text-[11px] leading-snug opacity-60">{card.hint}</p>}
        </article>
      ))}
    </section>
  )
}

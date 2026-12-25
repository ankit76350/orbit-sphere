import { AlertCircle } from 'lucide-react'
import { money, pct } from '../lib/format.js'

/**
 * One bar split into collected / still to come / overdue, with the amounts listed under it.
 * Overdue uses the status red and always carries an icon and the word, never the colour alone.
 */
export default function FeeCollection({ collected, expected, overdue }) {
  const pending = Math.max(expected - collected - overdue, 0)
  const parts = [
    { key: 'collected', label: 'Collected', amount: collected, cls: 'bg-orange-600' },
    { key: 'pending', label: 'Not due yet', amount: pending, cls: 'bg-gray-300' },
    { key: 'overdue', label: 'Overdue', amount: overdue, cls: 'bg-red-500', icon: AlertCircle, tone: 'text-red-700' },
  ]

  return (
    <div className="px-5 pb-5">
      <div className="text-[28px] font-semibold leading-none tracking-tight">{money(collected)}</div>
      <div className="mt-1 text-xs text-gray-600">
        {pct(collected / expected)} of {money(expected)} expected this month
      </div>

      <div className="mt-4 flex h-3 w-full gap-[2px] overflow-hidden rounded-full">
        {parts.map((p) => (
          <div key={p.key} className={p.cls} style={{ width: `${(p.amount / expected) * 100}%` }} title={`${p.label}: ${money(p.amount)}`} />
        ))}
      </div>

      <ul className="mt-4 flex flex-col gap-2 text-sm">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center justify-between">
            <span className={`flex items-center gap-2 ${p.tone ?? 'text-gray-600'}`}>
              <span className={`size-2.5 rounded-sm ${p.cls}`} />
              {p.icon && <p.icon size={14} />}
              {p.label}
            </span>
            <span className="tabular-nums font-medium">{money(p.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

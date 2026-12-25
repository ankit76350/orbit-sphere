import { ArrowUpRight, Minus } from 'lucide-react'

/**
 * One big number with a plain-language label under it.
 * `note` is the second line, e.g. "32 joined this month". `tone` colours the note.
 */
export default function StatTile({ label, value, note, tone = 'neutral', icon: Icon }) {
  const noteColor = { neutral: 'text-gray-600', good: 'text-green-700', bad: 'text-red-700' }[tone]
  const NoteIcon = tone === 'good' ? ArrowUpRight : tone === 'neutral' ? Minus : null
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-5 py-4">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-medium text-gray-600">{label}</div>
        {Icon && (
          <div className="grid size-8 place-items-center rounded-lg bg-gray-50 text-gray-600">
            <Icon size={16} />
          </div>
        )}
      </div>
      <div className="mt-2 text-[28px] font-semibold leading-none tracking-tight">{value}</div>
      <div className={`mt-2 flex items-center gap-1 text-xs ${noteColor}`}>
        {NoteIcon && <NoteIcon size={14} />}
        {note}
      </div>
    </div>
  )
}

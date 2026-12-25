import { useState } from 'react'
import { pct } from '../lib/format.js'

/**
 * Bar chart: share of students present each day this week.
 * One series, so no legend. Hover any bar for the exact number. Today's bar is labelled.
 */
export default function AttendanceChart({ data, total }) {
  const [hover, setHover] = useState(null)

  const width = 600, height = 220
  const pad = { top: 16, right: 12, bottom: 28, left: 40 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom
  const slot = plotW / data.length
  const barW = Math.min(36, slot * 0.5)
  const y = (v) => pad.top + plotH * (1 - v)

  return (
    <div className="relative px-3 pb-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[220px] w-full" role="img" aria-label="Attendance this week">
        {/* gridlines + ticks */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} className="stroke-gray-100" strokeWidth="1" />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" className="fill-gray-400">{pct(t)}</text>
          </g>
        ))}
        {/* baseline */}
        <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} className="stroke-gray-300" strokeWidth="1" />

        {data.map((d, i) => {
          const cx = pad.left + slot * i + slot / 2
          const top = y(d.present)
          const h = y(0) - top
          const r = 4
          const x = cx - barW / 2
          // Rounded only at the top, flat on the baseline.
          const path = `M${x},${y(0)} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${y(0)} Z`
          const active = hover === i
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              {/* hit target wider than the bar */}
              <rect x={pad.left + slot * i} y={pad.top} width={slot} height={plotH} fill="transparent" />
              <path d={path} className="fill-orange-600" opacity={hover === null || active ? 1 : 0.45} />
              {(
                <text x={cx} y={top - 6} textAnchor="middle" fontSize="11" fontWeight="600" className="fill-gray-900">{pct(d.present)}</text>
              )}
              <text x={cx} y={height - 8} textAnchor="middle" fontSize="12" className={d.today ? 'fill-gray-900' : 'fill-gray-400'} fontWeight={d.today ? 600 : 400}>
                {d.today ? 'Today' : d.day}
              </text>
            </g>
          )
        })}
      </svg>

      {hover !== null && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-md"
          style={{ left: `${((pad.left + slot * hover + slot / 2) / width) * 100}%`, top: 0 }}
        >
          <div className="font-medium text-gray-900">{data[hover].day}</div>
          <div className="text-gray-600">
            {pct(data[hover].present)} present · {Math.round(data[hover].present * total).toLocaleString('en-IN')} of {total.toLocaleString('en-IN')}
          </div>
        </div>
      )}
    </div>
  )
}

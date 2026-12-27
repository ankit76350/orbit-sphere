// This area's small UI pieces: cards, buttons, chips. Kept in one file while they are few.

export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-gray-200 bg-white flex flex-col ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function Button({ variant = 'primary', icon: Icon, children, className = '', ...rest }) {
  const look = {
    primary: 'bg-orange-600 text-white hover:bg-orange-700',
    secondary: 'border border-gray-200 bg-white text-gray-900 hover:bg-gray-50',
    ghost: 'text-orange-700 hover:bg-orange-50',
  }[variant]
  return (
    <button
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${look} ${className}`}
      {...rest}
    >
      {Icon && <Icon size={16} />}
      {children}
    </button>
  )
}

/** A short status word with a colour behind it. The word carries the meaning, the colour helps. */
export function Chip({ tone = 'neutral', children }) {
  const look = {
    neutral: 'bg-gray-50 text-gray-600',
    info: 'bg-gray-50 text-gray-600',
    good: 'bg-green-50 text-green-700',
    warn: 'bg-gray-50 text-amber-700',
    bad: 'bg-red-50 text-red-700',
  }[tone]
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${look}`}>{children}</span>
}

/** Plain table: header row in grey, hairlines between rows. */
/** `onRowClick(row)` makes every row open something; the first cell should also hold a real link. */
/** `groups` ([{ label, span }]) adds a row above the headings naming which record each run of columns comes from. */
export function Table({ columns, rows, keyField, onRowClick, groups }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          {groups && (
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
              {groups.map((g, i) => (
                <th key={g.label} colSpan={g.span} className={`px-5 pt-3 pb-1 ${i > 0 ? 'border-l border-gray-200' : ''}`}>{g.label}</th>
              ))}
            </tr>
          )}
          <tr className="text-left text-xs text-gray-400">
            {columns.map((c) => (
              <th key={c.key} className={`px-5 py-2 font-medium ${c.align === 'right' ? 'text-right' : ''}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[keyField]} onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`border-t border-gray-200 hover:bg-gray-50/60 ${onRowClick ? 'cursor-pointer' : ''}`}>
              {columns.map((c) => (
                <td key={c.key} className={`px-5 py-3 ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

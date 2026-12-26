import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { countries, flagOf } from '../data/countries.js'

/**
 * The dial-code picker beside a phone box. Shows the flag and code when closed; open, a search box
 * and the list with flag, country name and code. `value` and `onChange` carry the country object.
 */
export default function CountryCodeSelect({ value, onChange, invalid }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const root = useRef(null)
  const searchBox = useRef(null)

  // Close on a click anywhere else, or on Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!root.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    searchBox.current?.focus()
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return countries
    const digits = q.replace(/^\+/, '')
    return countries.filter((c) =>
      c.name.toLowerCase().includes(q) || c.iso.toLowerCase() === q || (digits && c.dial.slice(1).startsWith(digits)),
    )
  }, [query])

  function pick(country) {
    onChange(country)
    setOpen(false)
    setQuery('')
  }

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Country code, ${value.name} ${value.dial}`}
        className={`flex h-full items-center gap-1.5 rounded-xl border bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100 ${invalid ? 'border-red-400' : 'border-gray-200'}`}
      >
        <span aria-hidden="true">{flagOf(value.iso)}</span>
        <span className="tabular-nums">{value.dial}</span>
        <ChevronDown size={14} className="text-gray-400" />
      </button>

      {open && (
        <div className="absolute left-0 z-20 mt-1 w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
          <label className="flex items-center gap-2 border-b border-gray-200 px-3 py-2">
            <Search size={15} className="text-gray-400" />
            <input
              ref={searchBox}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country or code"
              className="w-full bg-transparent text-sm outline-none placeholder:text-gray-400"
            />
          </label>
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {matches.length === 0 && <li className="px-3 py-2 text-sm text-gray-400">No country matches.</li>}
            {matches.map((c) => {
              const selected = c.iso === value.iso
              return (
                <li key={c.iso} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => pick(c)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-gray-50 ${selected ? 'bg-orange-50 text-orange-700' : 'text-gray-900'}`}
                  >
                    <span aria-hidden="true">{flagOf(c.iso)}</span>
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="tabular-nums text-gray-600">{c.dial}</span>
                    {selected && <Check size={14} />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

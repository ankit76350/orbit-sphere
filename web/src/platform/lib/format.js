// Money and numbers the way an Indian school office reads them.

const inr = new Intl.NumberFormat('en-IN')

/** 1248 -> "1,248" */
export function num(n) {
  return inr.format(n)
}

/** 2840000 -> "₹28.4 L", 42500 -> "₹42,500" */
export function money(amount) {
  if (amount >= 1_00_00_000) return `₹${(amount / 1_00_00_000).toFixed(2).replace(/\.?0+$/, '')} Cr`
  if (amount >= 1_00_000) return `₹${(amount / 1_00_000).toFixed(1).replace(/\.0$/, '')} L`
  return `₹${inr.format(amount)}`
}

/** 0.94 -> "94%" */
export function pct(fraction) {
  return `${Math.round(fraction * 100)}%`
}

/** "Thursday, 25 December 2026" */
export function longDate(date = new Date()) {
  return date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function greeting(date = new Date()) {
  const h = date.getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

/** "2026-09-07T07:09:06.130Z" -> "7 Sept 2026"; a missing date -> "—" */
export function shortDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

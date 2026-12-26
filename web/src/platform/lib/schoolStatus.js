// The backend's school status words, said plainly, in the order of a school's life.
export const statuses = [
  ['PROVISIONING', 'Setting up', 'neutral'],
  ['ACTIVE', 'Active', 'good'],
  ['SUSPENDED', 'Suspended', 'bad'],
  ['OFFBOARDING', 'Leaving', 'warn'],
  ['CLOSED', 'Closed', 'neutral'],
  ['DELETION_PENDING', 'Being deleted', 'bad'],
]
export const statusLabel = Object.fromEntries(statuses.map(([code, label]) => [code, label]))
export const statusTone = Object.fromEntries(statuses.map(([code, , tone]) => [code, tone]))

// The backend stores codes; people read names. The browser knows them, so no list is kept here.
export function countryName(code) {
  if (!code) return null
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code } catch { return code }
}

export function languageName(tag) {
  if (!tag) return null
  try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) ?? tag } catch { return tag }
}

/** "Asia/Kolkata" becomes "Asia/Kolkata (GMT+5:30)", so a wrong zone is easy to spot. */
export function timeZoneName(zone) {
  if (!zone) return null
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(new Date())
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value
    return offset ? `${zone} (${offset})` : zone
  } catch { return zone }
}

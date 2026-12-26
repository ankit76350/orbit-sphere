import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Building2, KeyRound, LogOut } from 'lucide-react'
import { Card, Chip } from '../components/ui.jsx'
import ChangePasswordDialog from '../components/ChangePasswordDialog.jsx'
import SignOutDialog from '../components/SignOutDialog.jsx'
import { signOut } from '../redux/auth/authSlice.js'
import { loadProfile, selectProfile, selectProfileError, selectProfileStatus } from '../redux/profile/profileSlice.js'

/**
 * The school's own details, from GET /schools/current. Read-only for now; the edit endpoints
 * (profile, address, localization, logo) come next. At the bottom, the signed-in person's own two
 * actions: change password (identity #11) and sign out (#6), each behind a box that asks first.
 */
export default function Profile() {
  const dispatch = useDispatch()
  const school = useSelector(selectProfile)
  const status = useSelector(selectProfileStatus)
  const error = useSelector(selectProfileError)
  const [changingPassword, setChangingPassword] = useState(false)
  const [askingOut, setAskingOut] = useState(false)

  useEffect(() => {
    if (status === 'idle') dispatch(loadProfile())
  }, [dispatch, status])

  if (status === 'failed') {
    return <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>
  }
  if (!school) {
    return <div className="py-16 text-center text-sm text-gray-400">Loading the school…</div>
  }

  const statusTone = school.status === 'ACTIVE' ? 'good' : school.status === 'SUSPENDED' ? 'bad' : 'neutral'
  const webAddress = `${school.subdomain}.orbitsphere.in`

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="rounded-2xl border border-gray-200 bg-white flex items-center gap-4 px-6 py-5">
        {school.logoUrl
          ? <img src={school.logoUrl} alt="" className="size-14 shrink-0 rounded-xl border border-gray-200 object-cover" />
          : <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><Building2 size={26} /></div>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{school.schoolName}</h2>
            <Chip tone={statusTone}>{statusWord(school.status)}</Chip>
          </div>
          <div className="mt-0.5 text-sm text-gray-600">{webAddress}</div>
        </div>
        <div className="hidden shrink-0 text-right sm:block">
          <div className="text-xs text-gray-400">School id</div>
          <div className="font-mono text-xs text-gray-600">{school.schoolId}</div>
        </div>
      </div>

      <Card title="Contact">
        <Rows>
          <Row label="Account holder" value={school.accountHolderName} />
          <Row label="Web address" value={webAddress} />
          <Row label="Phone" value={school.phoneNumber} />
          <Row label="Email" value={school.emailAddress} />
        </Rows>
      </Card>

      <Card title="Address">
        <Rows>
          <Row label="Address line" value={school.addressLine} wide />
          <Row label="City" value={school.city} />
          <Row label="State" value={school.stateOrProvince} />
          <Row label="PIN code" value={school.postalCode} />
          <Row label="Country" value={countryName(school.countryCode)} />
        </Rows>
      </Card>

      <Card title="Language and time">
        <Rows>
          <Row label="Language" value={languageName(school.defaultLocale)} />
          <Row label="Time zone" value={timeZoneName(school.defaultTimeZone)} />
        </Rows>
      </Card>

      <Card title="Your account">
        <div className="flex flex-wrap items-center gap-2 px-5 pb-5">
          <button type="button" onClick={() => setChangingPassword(true)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            <KeyRound size={16} /> Change password
          </button>
          <button type="button" onClick={() => setAskingOut(true)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </Card>

      {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
      {askingOut && <SignOutDialog onCancel={() => setAskingOut(false)} onConfirm={() => { setAskingOut(false); dispatch(signOut()) }} />}
    </div>
  )
}

function statusWord(status) {
  return { ACTIVE: 'Active', SUSPENDED: 'Suspended', PENDING: 'Being set up' }[status] ?? status
}

// The backend stores codes; people read names. The browser knows them, so no list is kept here.
function countryName(code) {
  if (!code) return null
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) } catch { return code }
}

function languageName(tag) {
  if (!tag) return null
  try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) } catch { return tag }
}

/** "Asia/Kolkata" becomes "Asia/Kolkata (GMT+5:30)", so a wrong zone is easy to spot. */
function timeZoneName(zone) {
  if (!zone) return null
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(new Date())
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value
    return offset ? `${zone} (${offset})` : zone
  } catch { return zone }
}

/** The label-over-value pairs of a card, two to a line so no card is left half empty. */
function Rows({ children }) {
  return <div className="grid gap-x-8 gap-y-5 px-5 pb-5 sm:grid-cols-2">{children}</div>
}

function Row({ label, value, wide = false }) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <div className="text-xs text-gray-400">{label}</div>
      {value
        ? <div className="truncate text-sm">{value}</div>
        : <div className="text-sm text-gray-400">Not set</div>}
    </div>
  )
}

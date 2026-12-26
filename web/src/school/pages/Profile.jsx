import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Building2, Globe, MapPin, Phone, Mail, UserRound, Languages, Clock } from 'lucide-react'
import { Card, Chip } from '../components/ui.jsx'
import { loadProfile, selectProfile, selectProfileError, selectProfileStatus } from '../profile/profileSlice.js'

/**
 * The school's own details, from GET /schools/current. Read-only for now; the edit endpoints
 * (profile, address, localization, logo) come next.
 */
export default function Profile() {
  const dispatch = useDispatch()
  const school = useSelector(selectProfile)
  const status = useSelector(selectProfileStatus)
  const error = useSelector(selectProfileError)

  useEffect(() => {
    if (status === 'idle') dispatch(loadProfile())
  }, [dispatch, status])

  if (status === 'failed') {
    return <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>
  }
  if (!school) {
    return <div className="py-16 text-center text-sm text-gray-400">Loading the school…</div>
  }

  const address = [school.addressLine, school.city, school.stateOrProvince, school.postalCode].filter(Boolean).join(', ')
  const statusTone = school.status === 'ACTIVE' ? 'good' : school.status === 'SUSPENDED' ? 'bad' : 'neutral'

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        {school.logoUrl
          ? <img src={school.logoUrl} alt="" className="size-16 rounded-2xl border border-gray-200 object-cover" />
          : <div className="grid size-16 place-items-center rounded-2xl bg-orange-50 text-orange-700"><Building2 size={28} /></div>}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-xl font-semibold">{school.schoolName}</h2>
            <Chip tone={statusTone}>{statusWord(school.status)}</Chip>
          </div>
          <p className="text-sm text-gray-600">{school.subdomain}.orbitsphere.in</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Contact">
          <Row icon={UserRound} label="Account holder" value={school.accountHolderName} />
          <Row icon={Phone} label="Phone" value={school.phoneNumber} />
          <Row icon={Mail} label="Email" value={school.emailAddress} />
          <Row icon={Globe} label="Web address" value={`${school.subdomain}.orbitsphere.in`} />
        </Card>

        <Card title="Address">
          <Row icon={MapPin} label="Address" value={address} />
          <Row icon={Globe} label="Country" value={school.countryCode} />
        </Card>

        <Card title="Language and time">
          <Row icon={Languages} label="Language" value={school.defaultLocale} />
          <Row icon={Clock} label="Time zone" value={school.defaultTimeZone} />
        </Card>

        <Card title="Record">
          <Row icon={Building2} label="School id" value={school.schoolId} mono />
        </Card>
      </div>
    </div>
  )
}

function statusWord(status) {
  return { ACTIVE: 'Active', SUSPENDED: 'Suspended', PENDING: 'Being set up' }[status] ?? status
}

/** One line of a detail card: a small icon, the label, and the value or a grey "Not set". */
function Row({ icon: Icon, label, value, mono = false }) {
  return (
    <div className="flex items-start gap-3 border-b border-gray-100 py-3 last:border-0">
      <Icon size={16} className="mt-0.5 shrink-0 text-gray-400" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-gray-400">{label}</div>
        {value
          ? <div className={`truncate text-sm ${mono ? 'font-mono text-xs' : ''}`}>{value}</div>
          : <div className="text-sm text-gray-400">Not set</div>}
      </div>
    </div>
  )
}

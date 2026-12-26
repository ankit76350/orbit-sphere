import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, RefreshCw } from 'lucide-react'
import { Button, Card, Chip } from '../components/ui.jsx'
import { shortDate } from '../lib/format.js'
import { countryName, languageName, statusLabel, statusTone, timeZoneName } from '../lib/schoolStatus.js'
import { base } from '../nav.js'
import { loadSchool, selectSchool, selectSchoolDetail, selectSchoolRow } from '../redux/schools/schoolsSlice.js'

/**
 * One school as the platform sees it (core G2): the full record plus the lifecycle fields the
 * school itself never sees. The header is drawn from the list row straight away when the list
 * has it, so the page is not blank while the full record loads.
 */
export default function SchoolDetail() {
  const { schoolId } = useParams()
  const dispatch = useDispatch()
  const detail = useSelector(selectSchoolDetail)
  const full = useSelector(selectSchool(schoolId))
  const row = useSelector(selectSchoolRow(schoolId))

  useEffect(() => { dispatch(loadSchool({ id: schoolId })) }, [dispatch, schoolId])

  const mine = detail.id === schoolId
  const school = full ?? row
  const loading = mine && detail.status === 'loading'

  if (!school && mine && detail.status === 'failed') {
    const missing = detail.code === 'SCHOOL_NOT_FOUND'
    return (
      <div className="mx-auto max-w-3xl">
        <BackLink />
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-gray-600">{missing ? 'There is no school with this id.' : <span className="text-red-700">{detail.error}</span>}</p>
            {!missing && <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadSchool({ id: schoolId, force: true }))}>Try again</Button>}
          </div>
        </Card>
      </div>
    )
  }
  if (!school) {
    return (
      <div className="mx-auto max-w-3xl">
        <BackLink />
        <p className="py-16 text-center text-sm text-gray-400">Loading the school…</p>
      </div>
    )
  }

  const webAddress = `${school.subdomain}.orbitsphere.in`

  return (
    <div className={`mx-auto flex max-w-3xl flex-col gap-5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between">
        <BackLink />
        <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
          onClick={() => dispatch(loadSchool({ id: schoolId, force: true }))}>Refresh</Button>
      </div>

      <div className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white px-6 py-5">
        {school.logoUrl
          ? <img src={school.logoUrl} alt="" className="size-14 shrink-0 rounded-xl border border-gray-200 object-cover" />
          : <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><Building2 size={26} /></div>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{school.schoolName}</h2>
            <Chip tone={statusTone[school.status] ?? 'neutral'}>{statusLabel[school.status] ?? school.status}</Chip>
          </div>
          <div className="mt-0.5 text-sm text-gray-600">{webAddress}</div>
        </div>
        <div className="hidden shrink-0 text-right sm:block">
          <div className="text-xs text-gray-400">School id</div>
          <div className="font-mono text-xs text-gray-600">{school.schoolId}</div>
        </div>
      </div>

      {school.statusReason && (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-medium">Note from the platform team: </span>{school.statusReason}
        </div>
      )}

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
          <Row label="Address line" value={full ? school.addressLine : null} pending={!full} wide />
          <Row label="City" value={school.city} />
          <Row label="State" value={full ? school.stateOrProvince : null} pending={!full} />
          <Row label="PIN code" value={full ? school.postalCode : null} pending={!full} />
          <Row label="Country" value={countryName(school.countryCode)} />
        </Rows>
      </Card>

      <Card title="Language and time">
        <Rows>
          <Row label="Language" value={full ? languageName(school.defaultLocale) : null} pending={!full} />
          <Row label="Time zone" value={full ? timeZoneName(school.defaultTimeZone) : null} pending={!full} />
        </Rows>
      </Card>

      <Card title="History">
        <Rows>
          <Row label="Joined" value={shortDate(school.createdAt)} />
          <Row label="Went live" value={school.activatedAt ? shortDate(school.activatedAt) : null} />
          <Row label="Suspended on" value={school.suspendedAt ? shortDate(school.suspendedAt) : null} />
          <Row label="Last changed" value={full ? shortDate(school.updatedAt) : null} pending={!full} />
        </Rows>
      </Card>
    </div>
  )
}

function BackLink() {
  return (
    <Link to={`${base}/schools`} className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
      <ArrowLeft size={16} /> All schools
    </Link>
  )
}

/** The label-over-value pairs of a card, two to a line so no card is left half empty. */
function Rows({ children }) {
  return <div className="grid gap-x-8 gap-y-5 px-5 pb-5 sm:grid-cols-2">{children}</div>
}

function Row({ label, value, wide = false, pending = false }) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <div className="text-xs text-gray-400">{label}</div>
      {value
        ? <div className="truncate text-sm">{value}</div>
        : <div className="text-sm text-gray-400">{pending ? '…' : 'Not set'}</div>}
    </div>
  )
}

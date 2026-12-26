import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { ChevronLeft, ChevronRight, RefreshCw, School, Search } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import { num, shortDate } from '../lib/format.js'
import {
  loadSchools, setFilters,
  selectSchoolFilters, selectSchoolPage, selectSchoolsError, selectSchoolsStatus,
} from '../redux/schools/schoolsSlice.js'

// The backend's status words, said plainly. Order is the order of a school's life.
const statuses = [
  ['PROVISIONING', 'Setting up', 'neutral'],
  ['ACTIVE', 'Active', 'good'],
  ['SUSPENDED', 'Suspended', 'bad'],
  ['OFFBOARDING', 'Leaving', 'warn'],
  ['CLOSED', 'Closed', 'neutral'],
  ['DELETION_PENDING', 'Being deleted', 'bad'],
]
const statusLabel = Object.fromEntries(statuses.map(([code, label]) => [code, label]))
const statusTone = Object.fromEntries(statuses.map(([code, , tone]) => [code, tone]))

const sorts = [
  ['createdAt,desc', 'Newest first'],
  ['createdAt,asc', 'Oldest first'],
  ['name,asc', 'Name A to Z'],
  ['name,desc', 'Name Z to A'],
]

const countryName = new Intl.DisplayNames(['en'], { type: 'region' })
function place(row) {
  let country = row.countryCode
  try { country = countryName.of(row.countryCode) ?? row.countryCode } catch { /* keep the code */ }
  return [row.city, country].filter(Boolean).join(', ') || '—'
}

const fieldClass =
  'rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-600 focus:ring-2 focus:ring-orange-100'

/** Every school on the platform (core G1): search, filter by status, sort, and page through. */
export default function Schools() {
  const dispatch = useDispatch()
  const filters = useSelector(selectSchoolFilters)
  const page = useSelector(selectSchoolPage)
  const status = useSelector(selectSchoolsStatus)
  const error = useSelector(selectSchoolsError)

  // Asked whenever a filter changes. The slice answers from what it already has when it can, so
  // opening the page again or turning back a page costs no call.
  useEffect(() => { dispatch(loadSchools()) }, [dispatch, filters])

  // The search box waits for a short pause in typing before asking the backend.
  const [search, setSearch] = useState(filters.search)
  useEffect(() => {
    if (search === filters.search) return undefined
    const timer = setTimeout(() => dispatch(setFilters({ search })), 400)
    return () => clearTimeout(timer)
  }, [search, filters.search, dispatch])

  const rows = page?.content ?? []
  const total = page?.totalElements ?? 0
  const first = total === 0 ? 0 : page.page * page.size + 1
  const last = total === 0 ? 0 : page.page * page.size + rows.length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Schools</h2>
          <p className="mt-1 text-sm text-gray-600">
            {page ? `${num(total)} ${total === 1 ? 'school' : 'schools'} on the platform.` : 'Every school on the platform.'}
          </p>
        </div>
        <Button variant="secondary" icon={RefreshCw} disabled={status === 'loading'} className="disabled:opacity-40"
          onClick={() => dispatch(loadSchools({ force: true }))}>Refresh</Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 basis-64">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            className={`${fieldClass} w-full pl-10`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by school name or web address"
          />
        </label>
        <select className={fieldClass} value={filters.status} onChange={(e) => dispatch(setFilters({ status: e.target.value }))}>
          <option value="">All statuses</option>
          {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={fieldClass} value={filters.sort} onChange={(e) => dispatch(setFilters({ sort: e.target.value }))}>
          {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {status === 'failed' ? (
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-red-700">{error}</p>
            <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadSchools({ force: true }))}>Try again</Button>
          </div>
        </Card>
      ) : !page ? (
        <Card>
          <p className="px-8 py-12 text-center text-sm text-gray-400">Loading schools…</p>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center px-8 py-12 text-center">
            <div className="grid size-12 place-items-center rounded-2xl bg-gray-50 text-gray-600">
              <School size={22} />
            </div>
            <h3 className="mt-4 text-base font-semibold">No schools found</h3>
            <p className="mt-1 text-sm text-gray-600">
              {filters.search || filters.status ? 'Nothing matches this search. Try another name or clear the status.' : 'No school has signed up yet.'}
            </p>
          </div>
        </Card>
      ) : (
        <Card className={status === 'loading' ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Table
            keyField="schoolId"
            rows={rows}
            columns={[
              { key: 'school', label: 'School', render: (r) => (
                <div>
                  <div className="font-medium">{r.schoolName}</div>
                  <div className="text-xs text-gray-400">{r.subdomain}.orbitsphere.in</div>
                </div>
              ) },
              { key: 'holder', label: 'Account holder', render: (r) => (
                <div>
                  <div>{r.accountHolderName || '—'}</div>
                  <div className="text-xs text-gray-400">{r.emailAddress || r.phoneNumber || ''}</div>
                </div>
              ) },
              { key: 'place', label: 'Where', render: place },
              { key: 'status', label: 'Status', render: (r) => (
                <div>
                  <Chip tone={statusTone[r.status] ?? 'neutral'}>{statusLabel[r.status] ?? r.status}</Chip>
                  {r.statusReason && <div className="mt-1 max-w-xs text-xs text-gray-400">{r.statusReason}</div>}
                </div>
              ) },
              { key: 'createdAt', label: 'Joined', align: 'right', render: (r) => shortDate(r.createdAt) },
            ]}
          />
          <footer className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
            <span>Showing {num(first)}–{num(last)} of {num(total)}</span>
            <div className="flex gap-2">
              <Button variant="secondary" icon={ChevronLeft} disabled={!page.hasPrevious} className="disabled:opacity-40"
                onClick={() => dispatch(setFilters({ page: filters.page - 1 }))}>Previous</Button>
              <Button variant="secondary" disabled={!page.hasNext} className="disabled:opacity-40"
                onClick={() => dispatch(setFilters({ page: filters.page + 1 }))}>Next <ChevronRight size={16} /></Button>
            </div>
          </footer>
        </Card>
      )}
    </div>
  )
}

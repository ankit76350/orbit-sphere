import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Package, Plus, RefreshCw, Search } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import NewPlanDialog from '../components/NewPlanDialog.jsx'
import { num, price, shortDate } from '../lib/format.js'
import {
  loadPlans, setFilters,
  selectPlanFilters, selectPlanPage, selectPlansError, selectPlansStatus,
} from '../redux/plans/plansSlice.js'
import { base } from '../nav.js'

// The backend's words, said plainly.
const statuses = [
  ['DRAFT', 'Draft', 'neutral'],
  ['ACTIVE', 'On sale', 'good'],
  ['RETIRED', 'Retired', 'warn'],
]
const statusLabel = Object.fromEntries(statuses.map(([code, label]) => [code, label]))
const statusTone = Object.fromEntries(statuses.map(([code, , tone]) => [code, tone]))

const cycleWord = { MONTHLY: 'month', QUARTERLY: 'quarter', HALF_YEARLY: 'half year', YEARLY: 'year', CUSTOM: 'custom period' }

const sorts = [
  ['', 'Catalogue order'],
  ['listPrice,asc', 'Price low to high'],
  ['listPrice,desc', 'Price high to low'],
  ['name,asc', 'Name A to Z'],
  ['createdAt,desc', 'Newest first'],
]

const fieldClass =
  'rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-600 focus:ring-2 focus:ring-orange-100'

/** What we sell (plans #8): every plan version, with its price, limits and whether it is on sale. */
export default function Plans() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const filters = useSelector(selectPlanFilters)
  const page = useSelector(selectPlanPage)
  const status = useSelector(selectPlansStatus)
  const error = useSelector(selectPlansError)
  const [adding, setAdding] = useState(false)

  // Asked whenever a filter changes. The slice answers from what it already has when it can, so
  // opening the page again or turning back a page costs no call.
  useEffect(() => { dispatch(loadPlans()) }, [dispatch, filters])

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
  const filtered = Boolean(filters.search || filters.status || filters.publiclyAvailable)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Plans</h2>
          <p className="mt-1 text-sm text-gray-600">
            {page ? `${num(total)} plan ${total === 1 ? 'version' : 'versions'}. Each price change is its own version.` : 'What we sell and what each plan includes.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={RefreshCw} disabled={status === 'loading'} className="disabled:opacity-40"
            onClick={() => dispatch(loadPlans({ force: true }))}>Refresh</Button>
          <Button icon={Plus} onClick={() => setAdding(true)}>New plan</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 basis-64">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            className={`${fieldClass} w-full pl-10`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by plan name or code"
          />
        </label>
        <select className={fieldClass} value={filters.status} onChange={(e) => dispatch(setFilters({ status: e.target.value }))}>
          <option value="">All statuses</option>
          {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={fieldClass} value={filters.publiclyAvailable} onChange={(e) => dispatch(setFilters({ publiclyAvailable: e.target.value }))}>
          <option value="">Public and private</option>
          <option value="true">Public only</option>
          <option value="false">Private only</option>
        </select>
        <select className={fieldClass} value={filters.sort} onChange={(e) => dispatch(setFilters({ sort: e.target.value }))}>
          {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {status === 'failed' ? (
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-red-700">{error}</p>
            <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadPlans({ force: true }))}>Try again</Button>
          </div>
        </Card>
      ) : !page ? (
        <Card>
          <p className="px-8 py-12 text-center text-sm text-gray-400">Loading plans…</p>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center px-8 py-12 text-center">
            <div className="grid size-12 place-items-center rounded-2xl bg-gray-50 text-gray-600">
              <Package size={22} />
            </div>
            <h3 className="mt-4 text-base font-semibold">No plans found</h3>
            <p className="mt-1 text-sm text-gray-600">
              {filtered ? 'Nothing matches this search. Try another name or clear the filters.' : 'No plan has been created yet.'}
            </p>
          </div>
        </Card>
      ) : (
        <Card className={status === 'loading' ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Table
            keyField="planId"
            rows={rows}
            onRowClick={(r) => navigate(`${base}/plans/${r.planCode}`)}
            columns={[
              { key: 'plan', label: 'Plan', render: (r) => (
                <div>
                  <Link to={`${base}/plans/${r.planCode}`} className="font-medium hover:underline">{r.name}</Link>
                  <div className="text-xs text-gray-400">{r.planCode} · version {r.planVersion}</div>
                </div>
              ) },
              { key: 'price', label: 'Price', align: 'right', render: (r) => (
                <div>
                  <div>{price(r.listPrice, r.currencyCode)}</div>
                  <div className="text-xs text-gray-400">per {cycleWord[r.billingCycle] ?? r.billingCycle?.toLowerCase()}</div>
                </div>
              ) },
              { key: 'limits', label: 'Limits', render: (r) => (
                <div>
                  <div>{r.maxStudents == null ? 'Unlimited' : num(r.maxStudents)} students</div>
                  <div className="text-xs text-gray-400">{r.maxUsers == null ? 'Unlimited' : num(r.maxUsers)} users</div>
                </div>
              ) },
              { key: 'features', label: 'Features', align: 'right', render: (r) => num(r.featureCount ?? 0) },
              { key: 'status', label: 'Status', render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  <Chip tone={statusTone[r.status] ?? 'neutral'}>{statusLabel[r.status] ?? r.status}</Chip>
                  {!r.publiclyAvailable && <Chip>Private</Chip>}
                </div>
              ) },
              { key: 'effectiveFrom', label: 'Sold from', align: 'right', render: (r) => (
                <div>
                  <div>{shortDate(r.effectiveFrom)}</div>
                  {r.effectiveUntil && <div className="text-xs text-gray-400">until {shortDate(r.effectiveUntil)}</div>}
                </div>
              ) },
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

      {adding && (
        <NewPlanDialog
          // Closing after a save asks for the list again; the slice forgot the kept ones, so this is one call.
          onClose={() => { setAdding(false); dispatch(loadPlans()) }}
          onCreated={(plan) => { setAdding(false); navigate(`${base}/plans/${plan.planCode}/versions/${plan.planVersion}`) }}
        />
      )}
    </div>
  )
}

import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { Button, Card, Chip, Table } from './ui.jsx'
import { inputClass } from './form.jsx'
import { num, price, shortDate } from '../lib/format.js'
import { statusLabel as schoolStatusLabel, statusTone as schoolStatusTone } from '../lib/schoolStatus.js'
import { base } from '../nav.js'
import { loadPlanMenu, selectPlanMenu } from '../redux/plans/plansSlice.js'
import {
  loadPlatformSubscriptions, setPlatformFilters, selectPlatformList, selectPlatformPage,
} from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Every school's subscription in one list (plans #30): who is on what, who is suspended, whose
 * period is about to end. No school in the URL, so each row names its own, with the school's own
 * status beside it: a closed school with an active subscription is what this screen is for.
 *
 * Laid out by where each fact lives: the school first (schools), then the subscription
 * (school_subscriptions), then the plan it points at (plan_definitions). Opens on one row per
 * school, the period each is on now; "Current and past" shows every period a school has had.
 * Filtered, sorted and paged in the database; every answer is kept, so turning back a page or
 * putting a filter back asks nothing. The plan menu is the catalogue, asked once and kept.
 *
 * Shown on the Subscriptions page in the sidebar and on the All School Subscriptions tab of the
 * Plans page; both read the same kept answers, so opening one after the other asks nothing.
 */
const statuses = [
  ['TRIAL', 'On trial', 'info'], ['ACTIVE', 'Active', 'good'], ['PAST_DUE', 'Payment overdue', 'warn'],
  ['SUSPENDED', 'Suspended', 'warn'], ['CANCELLED', 'Cancelled', 'neutral'], ['EXPIRED', 'Expired', 'neutral'],
]
const statusLabel = Object.fromEntries(statuses.map(([code, label]) => [code, label]))
const statusTone = Object.fromEntries(statuses.map(([code, , tone]) => [code, tone]))
const cycles = [['MONTHLY', 'Monthly'], ['QUARTERLY', 'Quarterly'], ['HALF_YEARLY', 'Every six months'], ['YEARLY', 'Yearly'], ['CUSTOM', 'Custom period']]
const cycleLabel = Object.fromEntries(cycles)
const sorts = [
  ['currentPeriodEnd,asc', 'Ending soonest first'], ['currentPeriodEnd,desc', 'Ending latest first'],
  ['currentPeriodStart,desc', 'Newest period first'], ['contractedPrice,desc', 'Biggest contract first'],
  ['status,asc', 'By status'], ['updatedAt,desc', 'Last changed first'],
]

export default function AllSchoolSubscriptions() {
  const dispatch = useDispatch()
  const list = useSelector(selectPlatformList)
  const page = useSelector(selectPlatformPage)
  const plans = useSelector(selectPlanMenu)
  const { filters } = list
  const loading = list.status === 'loading'
  const set = (key) => (e) => dispatch(setPlatformFilters({ [key]: e.target.value }))

  useEffect(() => { dispatch(loadPlanMenu()) }, [dispatch])
  useEffect(() => { dispatch(loadPlatformSubscriptions()) }, [dispatch, filters])

  const rows = page?.content ?? []
  const total = page?.totalElements ?? 0
  const first = total === 0 ? 0 : page.page * page.size + 1
  const last = total === 0 ? 0 : Math.min(total, (page.page + 1) * page.size)
  const filtered = filters.status || filters.billingCycle || filters.planCode || filters.autoRenew || filters.current !== 'true'

  return (
    <div className={`flex flex-col gap-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${inputClass} w-auto`} value={filters.current} onChange={set('current')} aria-label="Which rows">
          <option value="true">One row per school</option>
          <option value="">Current and past periods</option>
          <option value="false">Past periods only</option>
        </select>
        <select className={`${inputClass} w-auto`} value={filters.status} onChange={set('status')} aria-label="Status">
          <option value="">Any status</option>
          {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.planCode} onChange={set('planCode')} aria-label="Plan">
          <option value="">Any plan</option>
          {(plans ?? []).map((p) => <option key={p.planCode} value={p.planCode}>{p.name}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.billingCycle} onChange={set('billingCycle')} aria-label="Billed">
          <option value="">Any cycle</option>
          {cycles.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.autoRenew} onChange={set('autoRenew')} aria-label="Renewal">
          <option value="">Renews or not</option>
          <option value="true">Renews on its own</option>
          <option value="false">Does not renew</option>
        </select>
        <select className={`${inputClass} w-auto`} value={filters.sort} onChange={set('sort')} aria-label="Sort">
          {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          {filtered && <Button variant="ghost" onClick={() => dispatch(setPlatformFilters({ status: '', billingCycle: '', planCode: '', autoRenew: '', current: 'true' }))}>Clear</Button>}
          <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
            onClick={() => dispatch(loadPlatformSubscriptions({ force: true }))}>Refresh</Button>
        </div>
      </div>

      {list.status === 'failed' && !page ? (
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-red-700">{list.error}</p>
            <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadPlatformSubscriptions({ force: true }))}>Try again</Button>
          </div>
        </Card>
      ) : !page ? (
        <p className="py-16 text-center text-sm text-gray-400">Loading the subscriptions…</p>
      ) : rows.length === 0 ? (
        <Card>
          <p className="px-8 py-12 text-center text-sm text-gray-600">{filtered ? 'No subscription matches these filters.' : 'No school has a subscription yet.'}</p>
        </Card>
      ) : (
        <Card title="Every school's subscription" action={<span className="text-sm text-gray-600">{num(total)} {total === 1 ? 'row' : 'rows'}</span>}>
          <Table
            keyField="subscriptionId"
            rows={rows}
            groups={[{ label: 'School', span: 2 }, { label: 'Subscription', span: 6 }, { label: 'Plan', span: 1 }]}
            columns={[
              { key: 'school', label: 'School', render: (r) => (
                <div>
                  <Link to={`${base}/plans/schools/${r.schoolId}`} className="font-medium hover:underline">{r.schoolName ?? r.schoolId}</Link>
                  {r.subdomain && <div className="text-xs text-gray-400">{r.subdomain}.orbitsphere.in</div>}
                </div>
              ) },
              { key: 'schoolStatus', label: 'School status', render: (r) => (
                r.schoolStatus ? <Chip tone={schoolStatusTone[r.schoolStatus] ?? 'neutral'}>{schoolStatusLabel[r.schoolStatus] ?? r.schoolStatus}</Chip> : <span className="text-gray-400">—</span>
              ) },
              { key: 'subscriptionNo', label: 'Number', render: (r) => (
                <div>
                  <div className="font-medium">{r.subscriptionNo}</div>
                  {r.current && filters.current !== 'true' && <div className="text-xs text-orange-700">Current</div>}
                </div>
              ) },
              { key: 'status', label: 'Status', render: (r) => (
                <div>
                  <Chip tone={statusTone[r.status] ?? 'neutral'}>{statusLabel[r.status] ?? r.status}</Chip>
                  {r.periodEnded && r.status !== 'EXPIRED' && <div className="mt-1 text-xs text-gray-400">Period over</div>}
                </div>
              ) },
              { key: 'period', label: 'Period', render: (r) => `${shortDate(r.currentPeriodStart)} to ${shortDate(r.currentPeriodEnd)}` },
              { key: 'billingCycle', label: 'Billed', render: (r) => cycleLabel[r.billingCycle] ?? r.billingCycle },
              { key: 'contractedPrice', label: 'Pays', align: 'right', render: (r) => price(r.contractedPrice, r.currencyCode) },
              { key: 'autoRenew', label: 'Renews on its own', render: (r) => (r.autoRenew == null ? '' : r.autoRenew ? 'Yes' : 'No') },
              { key: 'plan', label: 'Plan', render: (r) => (
                <div>
                  <div className="font-medium">{r.planName ?? <span className="text-gray-400">—</span>}</div>
                  {r.planCode && <Link to={`${base}/plans/${r.planCode}`} className="text-xs text-gray-400 hover:underline">{r.planCode}</Link>}
                </div>
              ) },
            ]}
          />
          <footer className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
            <span>Showing {num(first)}–{num(last)} of {num(total)}</span>
            <div className="flex gap-2">
              <Button variant="secondary" icon={ChevronLeft} disabled={!page.hasPrevious} className="disabled:opacity-40"
                onClick={() => dispatch(setPlatformFilters({ page: filters.page - 1 }))}>Previous</Button>
              <Button variant="secondary" disabled={!page.hasNext} className="disabled:opacity-40"
                onClick={() => dispatch(setPlatformFilters({ page: filters.page + 1 }))}>Next <ChevronRight size={16} /></Button>
            </div>
          </footer>
        </Card>
      )}
    </div>
  )
}

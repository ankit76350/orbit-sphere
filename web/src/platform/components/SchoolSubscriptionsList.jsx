import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { Button, Card, Chip, Table } from './ui.jsx'
import { inputClass } from './form.jsx'
import { num, price, shortDate } from '../lib/format.js'
import { base } from '../nav.js'
import {
  beginList, loadSubscriptions, setListFilters,
  selectSubscriptionList, selectSubscriptionsPage,
} from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Every subscription this school has ever had (plans #28): the trial it started on, the plan it
 * left, the period that lapsed, the cancellation from years ago. One row per subscription, the
 * subscription's own columns first and the plan it pointed at last, since those come from
 * plan_definitions. Filtered, sorted and paged in the database; every answer is kept, so turning
 * back a page or putting a filter back asks nothing.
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
  ['currentPeriodStart,desc', 'Newest period first'], ['currentPeriodStart,asc', 'Oldest period first'],
  ['currentPeriodEnd,desc', 'Latest end first'], ['createdAt,desc', 'Newest record first'], ['status,asc', 'By status'],
]

export default function SchoolSubscriptionsList({ schoolId }) {
  const dispatch = useDispatch()
  const list = useSelector(selectSubscriptionList)
  const page = useSelector(selectSubscriptionsPage(schoolId))
  const { filters } = list
  const mine = list.schoolId === schoolId
  const loading = mine && list.status === 'loading'
  const set = (key) => (e) => dispatch(setListFilters({ [key]: e.target.value }))

  useEffect(() => { dispatch(beginList(schoolId)) }, [dispatch, schoolId])
  useEffect(() => { if (mine) dispatch(loadSubscriptions({ schoolId })) }, [dispatch, schoolId, mine, filters])

  const rows = page?.content ?? []
  const total = page?.totalElements ?? 0
  const first = total === 0 ? 0 : page.page * page.size + 1
  const last = total === 0 ? 0 : Math.min(total, (page.page + 1) * page.size)
  const filtered = filters.status || filters.billingCycle || filters.current

  return (
    <div className={`flex flex-col gap-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${inputClass} w-auto`} value={filters.status} onChange={set('status')} aria-label="Status">
          <option value="">Any status</option>
          {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.billingCycle} onChange={set('billingCycle')} aria-label="Billed">
          <option value="">Any cycle</option>
          {cycles.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.current} onChange={set('current')} aria-label="Which rows">
          <option value="">Current and past</option>
          <option value="true">Current only</option>
          <option value="false">Past only</option>
        </select>
        <select className={`${inputClass} w-auto`} value={filters.sort} onChange={set('sort')} aria-label="Sort">
          {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          {filtered && <Button variant="ghost" onClick={() => dispatch(setListFilters({ status: '', billingCycle: '', current: '' }))}>Clear</Button>}
          <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
            onClick={() => dispatch(loadSubscriptions({ schoolId, force: true }))}>Refresh</Button>
        </div>
      </div>

      {mine && list.status === 'failed' && !page ? (
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-red-700">{list.error}</p>
            <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadSubscriptions({ schoolId, force: true }))}>Try again</Button>
          </div>
        </Card>
      ) : !page ? (
        <p className="py-16 text-center text-sm text-gray-400">Loading the subscriptions…</p>
      ) : rows.length === 0 ? (
        <Card>
          <p className="px-8 py-12 text-center text-sm text-gray-600">{filtered ? 'No subscription matches these filters.' : 'This school has never had a subscription.'}</p>
        </Card>
      ) : (
        <Card title="Subscriptions" action={<span className="text-sm text-gray-600">{num(total)} in all</span>}>
          <Table
            keyField="subscriptionId"
            rows={rows}
            groups={[{ label: 'Subscription', span: 7 }, { label: 'Plan', span: 1 }]}
            columns={[
              { key: 'subscriptionNo', label: 'Number', render: (r) => (
                <div>
                  <div className="font-medium">{r.subscriptionNo}</div>
                  {r.current && <div className="text-xs text-orange-700">Current</div>}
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
              { key: 'reasonForChanges', label: 'Last change', render: (r) => (
                r.reasonForChanges ? <div className="max-w-xs truncate text-gray-600" title={r.reasonForChanges}>{r.reasonForChanges}</div> : <span className="text-gray-400">—</span>
              ) },
              { key: 'plan', label: 'Plan', render: (r) => (
                <div>
                  <div className="font-medium">{r.planName}</div>
                  <Link to={`${base}/plans/${r.planCode}`} className="text-xs text-gray-400 hover:underline">{r.planCode}</Link>
                </div>
              ) },
            ]}
          />
          <footer className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
            <span>Showing {num(first)}–{num(last)} of {num(total)}</span>
            <div className="flex gap-2">
              <Button variant="secondary" icon={ChevronLeft} disabled={!page.hasPrevious} className="disabled:opacity-40"
                onClick={() => dispatch(setListFilters({ page: filters.page - 1 }))}>Previous</Button>
              <Button variant="secondary" disabled={!page.hasNext} className="disabled:opacity-40"
                onClick={() => dispatch(setListFilters({ page: filters.page + 1 }))}>Next <ChevronRight size={16} /></Button>
            </div>
          </footer>
        </Card>
      )}
    </div>
  )
}

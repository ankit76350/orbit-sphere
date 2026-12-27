import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { Button, Card, Chip, Table } from './ui.jsx'
import { inputClass } from './form.jsx'
import { num, shortDate } from '../lib/format.js'
import {
  beginHistory, loadHistory, setHistoryFilters,
  selectHistoryPage, selectSubscriptionHistory, selectSubscriptionsSeen,
} from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * The trail of the school's subscriptions (plans #29): what changed, when, who did it and why.
 * Laid out by where each fact lives: the subscription a change belongs to first
 * (school_subscriptions), then the change itself (subscription_history), with the plan each
 * change moved from and to last, since those names come from plan_definitions.
 *
 * Opens on every subscription the school has had, in one trail, where each row names its
 * subscription. The menu narrows it to the current one or to an older one; it lists the
 * subscriptions already seen on the All subscriptions tab, so it costs no call of its own.
 * Filtered, sorted and paged in the database; every answer is kept.
 */
const events = [
  ['CREATED', 'Created'], ['TRIAL_STARTED', 'Trial started'], ['ACTIVATED', 'Activated'], ['PLAN_CHANGED', 'Plan changed'],
  ['TERMS_CHANGED', 'Terms changed'], ['RENEWED', 'Renewed'], ['PAYMENT_PAST_DUE', 'Payment overdue'],
  ['SUSPENDED', 'Suspended'], ['RESUMED', 'Resumed'], ['CANCELLED', 'Cancelled'], ['EXPIRED', 'Expired'],
]
const eventLabel = Object.fromEntries(events)
const eventTone = { SUSPENDED: 'warn', CANCELLED: 'bad', EXPIRED: 'neutral', PAYMENT_PAST_DUE: 'warn', RESUMED: 'good', ACTIVATED: 'good', RENEWED: 'good' }
const statusLabel = { TRIAL: 'On trial', ACTIVE: 'Active', PAST_DUE: 'Payment overdue', SUSPENDED: 'Suspended', CANCELLED: 'Cancelled', EXPIRED: 'Expired' }
const sourceLabel = { ADMIN_PORTAL: 'Platform' }
const sorts = [['effectiveAt,desc', 'Newest change first'], ['effectiveAt,asc', 'Oldest change first'], ['eventType,asc', 'By event']]

export default function SubscriptionHistory({ schoolId }) {
  const dispatch = useDispatch()
  const history = useSelector(selectSubscriptionHistory)
  const page = useSelector(selectHistoryPage(schoolId))
  const seen = useSelector(selectSubscriptionsSeen(schoolId))
  const { filters } = history
  const mine = history.schoolId === schoolId
  const loading = mine && history.status === 'loading'
  const set = (key) => (e) => dispatch(setHistoryFilters({ [key]: e.target.value }))
  // The reason search waits until typing pauses, so a word costs one call, not one per letter.
  const [reason, setReason] = useState(filters.reason)
  useEffect(() => {
    if (reason === filters.reason) return undefined
    const t = setTimeout(() => dispatch(setHistoryFilters({ reason })), 400)
    return () => clearTimeout(t)
  }, [dispatch, reason, filters.reason])

  useEffect(() => { dispatch(beginHistory(schoolId)) }, [dispatch, schoolId])
  useEffect(() => { if (mine) dispatch(loadHistory({ schoolId })) }, [dispatch, schoolId, mine, filters])

  const rows = page?.content ?? []
  const total = page?.totalElements ?? 0
  const first = total === 0 ? 0 : page.page * page.size + 1
  const last = total === 0 ? 0 : Math.min(total, (page.page + 1) * page.size)
  const filtered = filters.eventType || filters.reason.trim()
  const whole = filters.no === 'all'
  const chosen = seen.find((s) => s.subscriptionId === filters.no)
  const subscriptionNo = whole ? null : (rows[0]?.subscriptionNo ?? chosen?.subscriptionNo ?? null)
  const title = whole ? 'History of every subscription' : subscriptionNo ? `History of ${subscriptionNo}` : 'History'
  const none = mine && history.status === 'failed' && history.errorCode === 'SUBSCRIPTION_NOT_FOUND'

  return (
    <div className={`flex flex-col gap-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${inputClass} w-auto`} value={filters.no} onChange={set('no')} aria-label="Which subscription"
          title={seen.length ? 'Pick a subscription' : 'Open All subscriptions once to pick an older one here'}>
          <option value="all">All subscriptions</option>
          <option value="current">Current subscription</option>
          {seen.filter((s) => !s.current).map((s) => <option key={s.subscriptionId} value={s.subscriptionId}>{s.subscriptionNo} · {s.planName}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.eventType} onChange={set('eventType')} aria-label="Event">
          <option value="">Any event</option>
          {events.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <input className={`${inputClass} w-56`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Search the reasons" aria-label="Search the reasons" />
        <select className={`${inputClass} w-auto`} value={filters.sort} onChange={set('sort')} aria-label="Sort">
          {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          {filtered && <Button variant="ghost" onClick={() => { setReason(''); dispatch(setHistoryFilters({ eventType: '', reason: '' })) }}>Clear</Button>}
          <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
            onClick={() => dispatch(loadHistory({ schoolId, force: true }))}>Refresh</Button>
        </div>
      </div>

      {mine && history.status === 'failed' && !page ? (
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            {none ? (
              <p className="text-sm text-gray-600">{filters.no === 'current' ? 'This school has no current subscription, so there is no trail yet.' : 'That subscription is not this school\'s.'}</p>
            ) : (
              <>
                <p className="text-sm text-red-700">{history.error}</p>
                <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadHistory({ schoolId, force: true }))}>Try again</Button>
              </>
            )}
          </div>
        </Card>
      ) : !page ? (
        <p className="py-16 text-center text-sm text-gray-400">Loading the history…</p>
      ) : (
        <Card title={title} action={<span className="text-sm text-gray-600">{num(total)} {total === 1 ? 'change' : 'changes'}</span>}>
          {rows.length === 0 ? (
            <p className="px-8 py-12 text-center text-sm text-gray-600">{filtered ? 'No change matches these filters.' : whole ? 'This school has no subscription yet, so there is no trail.' : 'Nothing has changed yet.'}</p>
          ) : (
            <>
              <Table
                keyField="historyId"
                rows={rows}
                groups={whole
                  ? [{ label: 'Subscription', span: 1 }, { label: 'Change', span: 6 }, { label: 'Plan', span: 2 }]
                  : [{ label: 'Change', span: 6 }, { label: 'Plan', span: 2 }]}
                columns={[
                  ...(whole ? [{ key: 'subscriptionNo', label: 'Number', render: (r) => r.subscriptionNo ?? <span className="text-gray-400">—</span> }] : []),
                  { key: 'effectiveAt', label: 'When', render: (r) => (
                    <div>
                      <div>{shortDate(r.effectiveAt)}</div>
                      {r.recordedAt && r.recordedAt.slice(0, 10) !== (r.effectiveAt ?? '').slice(0, 10) && <div className="text-xs text-gray-400">Recorded {shortDate(r.recordedAt)}</div>}
                    </div>
                  ) },
                  { key: 'eventType', label: 'What happened', render: (r) => <Chip tone={eventTone[r.eventType] ?? 'neutral'}>{eventLabel[r.eventType] ?? r.eventType}</Chip> },
                  { key: 'status', label: 'Status', render: (r) => (
                    r.previousStatus === r.newStatus
                      ? <span className="text-gray-600">{statusLabel[r.newStatus] ?? r.newStatus ?? '—'}</span>
                      : <span><span className="text-gray-400">{statusLabel[r.previousStatus] ?? r.previousStatus ?? '—'}</span> <span className="text-gray-400">to</span> {statusLabel[r.newStatus] ?? r.newStatus ?? '—'}</span>
                  ) },
                  { key: 'reason', label: 'Why', render: (r) => (
                    r.reason ? <div className="max-w-md whitespace-normal text-gray-600">{r.reason}</div> : <span className="text-gray-400">—</span>
                  ) },
                  { key: 'performedBy', label: 'Who', render: (r) => r.performedByDocsId ?? <span className="text-gray-400">Not recorded</span> },
                  { key: 'source', label: 'From', render: (r) => (
                    <div>
                      <div>{sourceLabel[r.source] ?? r.source ?? '—'}</div>
                      {r.sourceEventId && <div className="text-xs text-gray-400">{r.sourceEventId}</div>}
                    </div>
                  ) },
                  { key: 'previousPlan', label: 'From plan', render: (r) => <PlanCell code={r.previousPlanCode} name={r.previousPlanName} /> },
                  { key: 'newPlan', label: 'To plan', render: (r) => <PlanCell code={r.newPlanCode} name={r.newPlanName} /> },
                ]}
              />
              <footer className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
                <span>Showing {num(first)}–{num(last)} of {num(total)}</span>
                <div className="flex gap-2">
                  <Button variant="secondary" icon={ChevronLeft} disabled={!page.hasPrevious} className="disabled:opacity-40"
                    onClick={() => dispatch(setHistoryFilters({ page: filters.page - 1 }))}>Previous</Button>
                  <Button variant="secondary" disabled={!page.hasNext} className="disabled:opacity-40"
                    onClick={() => dispatch(setHistoryFilters({ page: filters.page + 1 }))}>Next <ChevronRight size={16} /></Button>
                </div>
              </footer>
            </>
          )}
        </Card>
      )}
    </div>
  )
}

function PlanCell({ code, name }) {
  if (!code && !name) return <span className="text-gray-400">—</span>
  return (
    <div>
      <div>{name ?? code}</div>
      {name && code && <div className="text-xs text-gray-400">{code}</div>}
    </div>
  )
}

import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CreditCard, RefreshCw } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import { num, price, shortDate } from '../lib/format.js'
import { metricWord, overageLabel } from '../lib/planFeatures.js'
import { base } from '../nav.js'
import { loadSchool, selectSchool, selectSchoolRow } from '../redux/schools/schoolsSlice.js'
import { loadSubscription, selectSubscription, selectSubscriptionOne } from '../redux/subscriptions/subscriptionsSlice.js'

// The backend's words, said plainly.
const statusLabel = { TRIAL: 'On trial', ACTIVE: 'Active', PAST_DUE: 'Payment overdue', SUSPENDED: 'Suspended', CANCELLED: 'Cancelled', EXPIRED: 'Expired' }
const statusTone = { TRIAL: 'info', ACTIVE: 'good', PAST_DUE: 'warn', SUSPENDED: 'warn', CANCELLED: 'neutral', EXPIRED: 'neutral' }
const cycleLabel = { MONTHLY: 'Monthly', QUARTERLY: 'Quarterly', HALF_YEARLY: 'Every six months', YEARLY: 'Yearly', CUSTOM: 'Custom period' }
const planStatusLabel = { DRAFT: 'Draft', ACTIVE: 'On sale', RETIRED: 'Retired' }

/**
 * What one school is on right now (plans #27): the plan, where the subscription is in its life,
 * the money, the limits in force and the features. Opened from the Schools tab of the Plans page.
 * The top carries only the school's name; everything below is the subscription.
 */
export default function SchoolSubscription() {
  const { schoolId } = useParams()
  const dispatch = useDispatch()
  const one = useSelector(selectSubscriptionOne)
  const sub = useSelector(selectSubscription(schoolId))
  // The name comes from the kept list row when there is one; only a direct link costs a school read.
  const row = useSelector(selectSchoolRow(schoolId))
  const school = useSelector(selectSchool(schoolId))
  const name = row?.schoolName ?? school?.schoolName ?? null

  useEffect(() => { dispatch(loadSubscription({ schoolId })) }, [dispatch, schoolId])
  useEffect(() => { if (!row && !school) dispatch(loadSchool({ id: schoolId })) }, [dispatch, schoolId, row, school])

  const mine = one.schoolId === schoolId
  const loading = mine && one.status === 'loading'
  const refresh = <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
    onClick={() => dispatch(loadSubscription({ schoolId, force: true }))}>Refresh</Button>

  const top = (
    <div className="flex items-center justify-between">
      <div>
        <BackLink />
        <h2 className="mt-3 text-2xl font-semibold tracking-tight">{name ?? 'School'}</h2>
      </div>
      {refresh}
    </div>
  )

  if (!sub && mine && one.status === 'failed') {
    const none = one.errorCode === 'SUBSCRIPTION_NOT_FOUND'
    const noSchool = one.errorCode === 'SCHOOL_NOT_FOUND'
    return (
      <div className="flex flex-col gap-6">
        {top}
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <div className="grid size-12 place-items-center rounded-2xl bg-gray-50 text-gray-600"><CreditCard size={22} /></div>
            {none ? (
              <>
                <h3 className="text-base font-semibold">No subscription yet</h3>
                <p className="text-sm text-gray-600">This school is not on any plan.</p>
              </>
            ) : noSchool ? (
              <p className="text-sm text-gray-600">There is no school with this id.</p>
            ) : (
              <>
                <p className="text-sm text-red-700">{one.error}</p>
                <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadSubscription({ schoolId, force: true }))}>Try again</Button>
              </>
            )}
          </div>
        </Card>
      </div>
    )
  }
  if (!sub) {
    return (
      <div className="flex flex-col gap-6">
        {top}
        <p className="py-16 text-center text-sm text-gray-400">Loading the subscription…</p>
      </div>
    )
  }

  const features = sub.features ?? []
  const periodWord = sub.periodEnded ? 'Ended' : sub.daysRemaining == null ? '' : `${num(sub.daysRemaining)} ${sub.daysRemaining === 1 ? 'day' : 'days'} left`

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      {top}

      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white px-6 py-5">
        <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><CreditCard size={26} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg font-semibold">{sub.planName}</h3>
            <Chip tone={statusTone[sub.status] ?? 'neutral'}>{statusLabel[sub.status] ?? sub.status}</Chip>
            {sub.planRetired && <Chip tone="warn">Plan retired</Chip>}
            {sub.hasDiscount && <Chip tone="info">Discounted</Chip>}
          </div>
          <div className="mt-0.5 text-sm text-gray-600">
            <Link to={`${base}/plans/${sub.planCode}`} className="hover:underline">{sub.planCode}</Link> · {sub.subscriptionNo}
          </div>
          {sub.note && <p className="mt-2 max-w-2xl text-sm text-gray-600">{sub.note}</p>}
        </div>
      </div>

      <Card title="Period">
        <Rows>
          <Row label="Billed" value={cycleLabel[sub.billingCycle] ?? sub.billingCycle} />
          <Row label="Current period" value={`${shortDate(sub.currentPeriodStart)} to ${shortDate(sub.currentPeriodEnd)}`} />
          <Row label="Time left" value={periodWord} />
          <Row label="Renews on its own" value={sub.autoRenew == null ? null : (sub.autoRenew ? 'Yes' : 'No')} />
        </Rows>
      </Card>

      <Card title="Price">
        <Rows>
          <Row label="This school pays" value={`${price(sub.contractedPrice, sub.currencyCode)} per period`} />
          <Row label="Plan's list price" value={price(sub.planListPrice, sub.currencyCode)} />
          <Row label="Currency" value={sub.currencyCode} />
          {sub.billingCustomerReference && <Row label="Billing reference" value={sub.billingCustomerReference} />}
        </Rows>
      </Card>

      <Card title="Limits in force">
        <Rows>
          <Row label="Most students" value={sub.maxStudents == null ? 'Unlimited' : num(sub.maxStudents)} />
          <Row label="Most staff accounts" value={sub.maxUsers == null ? 'Unlimited' : num(sub.maxUsers)} />
          <Row label="Agreed separately" value={sub.hasLimitOverrides ? 'Yes, these differ from the plan' : 'No, the plan\'s own limits'} />
        </Rows>
      </Card>

      <Card title={`Features (${num(features.length)})`}>
        {features.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-400">None.</p>
        ) : (
          <Table
            keyField="featureCode"
            rows={features}
            columns={[
              { key: 'label', label: 'Feature', render: (f) => (
                <div>
                  <div className="font-medium">{f.label ?? f.featureCode}</div>
                  {f.description && <div className="text-xs text-gray-400">{f.description}</div>}
                </div>
              ) },
              { key: 'enabled', label: 'State', render: (f) => <Chip tone={f.enabled === false ? 'neutral' : 'good'}>{f.enabled === false ? 'Switched off' : 'On'}</Chip> },
              { key: 'limit', label: 'Usage limit', align: 'right', render: (f) => (
                f.usageLimit == null ? <span className="text-gray-400">No limit</span> : `${num(f.usageLimit)} ${metricWord[f.usageMetric] ?? (f.usageMetric ? f.usageMetric.toLowerCase() : '')}`
              ) },
              { key: 'overage', label: 'At the limit', render: (f) => f.overagePolicy ? (overageLabel[f.overagePolicy] ?? f.overagePolicy) : <span className="text-gray-400">—</span> },
            ]}
          />
        )}
      </Card>

      <Card title="Plan">
        <Rows>
          <Row label="Plan" value={`${sub.planName} (${sub.planCode})`} />
          <Row label="Plan status" value={planStatusLabel[sub.planStatus] ?? sub.planStatus} />
          <Row label="Last change" value={sub.reasonForChanges} />
        </Rows>
      </Card>
    </div>
  )
}

function BackLink() {
  return (
    <Link to={`${base}/plans?tab=schools`} className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
      <ArrowLeft size={16} /> All schools
    </Link>
  )
}

function Rows({ children }) {
  return <div className="grid gap-x-8 gap-y-5 px-5 pb-5 sm:grid-cols-3">{children}</div>
}

function Row({ label, value }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-gray-400">{label}</div>
      {value ? <div className="truncate text-sm">{value}</div> : <div className="text-sm text-gray-400">Not set</div>}
    </div>
  )
}

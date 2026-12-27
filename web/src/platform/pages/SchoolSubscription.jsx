import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, Ban, CreditCard, Package, PauseCircle, Pencil, PlayCircle, RefreshCw, RotateCw, School as SchoolIcon } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import EditSubscriptionDialog from '../components/EditSubscriptionDialog.jsx'
import ChangePlanDialog from '../components/ChangePlanDialog.jsx'
import RenewSubscriptionDialog from '../components/RenewSubscriptionDialog.jsx'
import SuspendSubscriptionDialog from '../components/SuspendSubscriptionDialog.jsx'
import ResumeSubscriptionDialog from '../components/ResumeSubscriptionDialog.jsx'
import CancelSubscriptionDialog from '../components/CancelSubscriptionDialog.jsx'
import SchoolSubscriptionsList from '../components/SchoolSubscriptionsList.jsx'
import SubscriptionHistory from '../components/SubscriptionHistory.jsx'
import { num, price, shortDate } from '../lib/format.js'
import { metricWord, overageLabel } from '../lib/planFeatures.js'
import { countryName, statusLabel as schoolStatusLabel, statusTone as schoolStatusTone } from '../lib/schoolStatus.js'
import { base } from '../nav.js'
import { forgetSchool, loadSchool, selectSchool, selectSchoolRow } from '../redux/schools/schoolsSlice.js'
import { loadSubscription, selectSubscription, selectSubscriptionOne } from '../redux/subscriptions/subscriptionsSlice.js'

// The backend's words, said plainly.
const statusLabel = { TRIAL: 'On trial', ACTIVE: 'Active', PAST_DUE: 'Payment overdue', SUSPENDED: 'Suspended', CANCELLED: 'Cancelled', EXPIRED: 'Expired' }
const statusTone = { TRIAL: 'info', ACTIVE: 'good', PAST_DUE: 'warn', SUSPENDED: 'warn', CANCELLED: 'neutral', EXPIRED: 'neutral' }
const cycleLabel = { MONTHLY: 'Monthly', QUARTERLY: 'Quarterly', HALF_YEARLY: 'Every six months', YEARLY: 'Yearly', CUSTOM: 'Custom period' }
const planStatusLabel = { DRAFT: 'Draft', ACTIVE: 'On sale', RETIRED: 'Retired' }
const planStatusTone = { DRAFT: 'neutral', ACTIVE: 'good', RETIRED: 'warn' }

const tabs = [
  ['current', 'Current', 'What the school is on now, and everything that can be done to it'],
  ['all', 'All subscriptions', 'Every subscription this school has ever had, the current one included'],
  ['history', 'History', 'What changed, when, who did it and why'],
]

/**
 * One school's subscriptions, opened from the Schools tab of the Plans page. The school (schools)
 * sits on top; three tabs below it, remembered in the URL (?tab=all, ?tab=history):
 *
 *   Current            what it is on right now (plans #27), laid out by where each fact lives: its
 *                      subscription (school_subscriptions), then the plan it points at
 *                      (plan_definitions). The terms can be edited (plans #14) while it is on
 *                      trial or active; the school can be moved onto another plan (plans #16),
 *                      renewed once its period has ended (plans #17), suspended (plans #19),
 *                      resumed (plans #20) or cancelled (plans #21).
 *   All subscriptions  every row it has ever had (plans #28), in a table.
 *   History            the trail of one subscription (plans #29), the current one first.
 *
 * Each tab asks only for its own data, and only once while the kept answer is fresh.
 */
export default function SchoolSubscription() {
  const { schoolId } = useParams()
  const [params] = useSearchParams()
  const tab = tabs.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'current'
  const dispatch = useDispatch()
  // The school comes from the kept list row when there is one; only a direct link costs a school read.
  const row = useSelector(selectSchoolRow(schoolId))
  const record = useSelector(selectSchool(schoolId))
  const school = record ?? row

  useEffect(() => { if (!row && !record) dispatch(loadSchool({ id: schoolId })) }, [dispatch, schoolId, row, record])

  return (
    <div className="flex flex-col gap-6">
      <SchoolSection school={school} />

      <nav className="flex gap-6 border-b border-gray-200" aria-label="Subscription sections">
        {tabs.map(([key, label, hint]) => (
          <Link
            key={key}
            to={key === 'current' ? `${base}/plans/schools/${schoolId}` : `${base}/plans/schools/${schoolId}?tab=${key}`}
            title={hint}
            aria-current={tab === key ? 'page' : undefined}
            className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === key ? 'border-orange-600 text-gray-900' : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {tab === 'all' ? <SchoolSubscriptionsList schoolId={schoolId} />
        : tab === 'history' ? <SubscriptionHistory schoolId={schoolId} />
        : <CurrentSubscription schoolId={schoolId} school={school} />}
    </div>
  )
}

/** The Current tab: the subscription the school is on (#27) and everything that can be done to it. */
function CurrentSubscription({ schoolId, school }) {
  const dispatch = useDispatch()
  const one = useSelector(selectSubscriptionOne)
  const sub = useSelector(selectSubscription(schoolId))
  const [editing, setEditing] = useState(false)
  const [changing, setChanging] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [suspending, setSuspending] = useState(false)
  const [resuming, setResuming] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const closeChange = useCallback(() => setChanging(false), [])
  const closeSuspend = useCallback(() => setSuspending(false), [])
  const closeResume = useCallback(() => setResuming(false), [])
  // A plan change or a resume can take the school active and a suspension takes it suspended, so
  // when the school's status may have moved its kept copy is forgotten and read again.
  const planChanged = useCallback(() => {
    setChanging(false)
    if (school?.status && school.status !== 'ACTIVE') dispatch(forgetSchool(schoolId))
  }, [dispatch, schoolId, school?.status])
  const suspended = useCallback(() => {
    setSuspending(false)
    if (school?.status === 'ACTIVE') dispatch(forgetSchool(schoolId))
  }, [dispatch, schoolId, school?.status])
  const resumed = useCallback(() => {
    setResuming(false)
    if (school?.status === 'SUSPENDED') dispatch(forgetSchool(schoolId))
  }, [dispatch, schoolId, school?.status])

  useEffect(() => { dispatch(loadSubscription({ schoolId })) }, [dispatch, schoolId])

  const mine = one.schoolId === schoolId
  const loading = mine && one.status === 'loading'

  const top = (
    <div className="flex justify-end">
      <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
        onClick={() => dispatch(loadSubscription({ schoolId, force: true }))}>Refresh</Button>
    </div>
  )

  if (!sub && mine && one.status === 'failed') {
    const none = one.errorCode === 'SUBSCRIPTION_NOT_FOUND'
    const noSchool = one.errorCode === 'SCHOOL_NOT_FOUND'
    return (
      <div className="flex flex-col gap-6">
        {top}
        <Card title="Subscription">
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
  // Only a trial or active subscription can be edited; every other status has its own way out.
  const editable = sub.status === 'TRIAL' || sub.status === 'ACTIVE'
  const lockedWhy = { PAST_DUE: 'renew it once the bill is settled, or change its plan', SUSPENDED: 'resume it first', CANCELLED: 'change its plan, which opens a new period', EXPIRED: 'change its plan' }[sub.status]
  // Any subscription status may change plan; it is the school that must still be with us.
  const schoolCanChange = !school?.status || ['PROVISIONING', 'ACTIVE', 'SUSPENDED'].includes(school.status)
  // Renewal needs a period that has ended, a subscription that is active, overdue or expired, a
  // plan still on sale, and a school still with us. The first reason that fails is the tooltip.
  const renewWhy = !schoolCanChange ? `A school that is ${(schoolStatusLabel[school?.status] ?? school?.status ?? '').toLowerCase()} cannot renew.`
    : !['ACTIVE', 'PAST_DUE', 'EXPIRED'].includes(sub.status) ? `A ${(statusLabel[sub.status] ?? sub.status).toLowerCase()} subscription cannot be renewed: ${sub.status === 'TRIAL' ? 'convert it with Change the plan' : sub.status === 'SUSPENDED' ? 'resume it first' : 'change its plan instead'}.`
    : sub.planRetired ? 'Its plan is retired, so it cannot be renewed: change the plan instead.'
    : !sub.periodEnded ? 'The current period has not ended yet.'
    : ''
  // Only an active or overdue subscription can be suspended; the school must still be with us.
  const suspendWhy = !schoolCanChange ? `A school that is ${(schoolStatusLabel[school?.status] ?? school?.status ?? '').toLowerCase()} cannot be suspended.`
    : !['ACTIVE', 'PAST_DUE'].includes(sub.status) ? `A ${(statusLabel[sub.status] ?? sub.status).toLowerCase()} subscription cannot be suspended: ${sub.status === 'SUSPENDED' ? 'it already is' : sub.status === 'TRIAL' ? 'there is no unpaid bill behind a trial' : 'it has ended, so there is no access left to stop'}.`
    : ''
  // Only a suspended subscription can be resumed. The two buttons swap: Suspend shows until the
  // subscription is suspended, then Resume takes its place.
  const resumeWhy = !schoolCanChange ? `A school that is ${(schoolStatusLabel[school?.status] ?? school?.status ?? '').toLowerCase()} cannot be resumed.` : ''
  // Almost anything can be cancelled; only a deleted school, or a subscription already over, cannot.
  // A cancellation already scheduled can still be brought forward to stop access now.
  const ended = sub.status === 'EXPIRED' || (sub.status === 'CANCELLED' && sub.periodEnded)
  const cancelWhy = ['DELETED', 'DELETION_PENDING'].includes(school?.status) ? 'A school being deleted has nothing left to cancel.'
    : ended ? 'This subscription has already ended.'
    : ''
  const timeLeft = sub.periodEnded ? 'Ended' : sub.daysRemaining == null ? '' : `${num(sub.daysRemaining)} ${sub.daysRemaining === 1 ? 'day' : 'days'} left`

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      {top}

      {/* school_subscriptions — the row this school is on */}
      <Card title="Subscription" action={(
        <div className="flex items-center gap-3">
          <Chip tone={statusTone[sub.status] ?? 'neutral'}>{statusLabel[sub.status] ?? sub.status}</Chip>
          <Button variant="secondary" icon={Pencil} disabled={!editable} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={editable ? 'Change its status, dates, cycle, limits or auto renewal' : `A ${(statusLabel[sub.status] ?? sub.status).toLowerCase()} subscription cannot be edited: ${lockedWhy ?? 'use its own endpoint'}.`}
            onClick={() => setEditing(true)}>Edit the terms</Button>
          <Button variant="secondary" icon={ArrowLeftRight} disabled={!schoolCanChange} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={schoolCanChange ? 'Close this subscription and open one on another plan' : `A school that is ${(schoolStatusLabel[school.status] ?? school.status).toLowerCase()} cannot change plan.`}
            onClick={() => setChanging(true)}>Change the plan</Button>
          <Button variant="secondary" icon={RotateCw} disabled={Boolean(renewWhy)} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={renewWhy || 'Open the next period on the same terms'}
            onClick={() => setRenewing(true)}>Renew</Button>
          {sub.status === 'SUSPENDED'
            ? (
              <Button variant="secondary" icon={PlayCircle} disabled={Boolean(resumeWhy)} className="disabled:cursor-not-allowed disabled:opacity-40"
                title={resumeWhy || 'Allow every feature again and unlock the school'}
                onClick={() => setResuming(true)}>Resume</Button>
            )
            : (
              <Button variant="secondary" icon={PauseCircle} disabled={Boolean(suspendWhy)} className="disabled:cursor-not-allowed disabled:opacity-40"
                title={suspendWhy || 'Refuse every feature and lock the school until it is resumed'}
                onClick={() => setSuspending(true)}>Suspend</Button>
            )}
          <Button variant="secondary" icon={Ban} disabled={Boolean(cancelWhy)} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={cancelWhy || (sub.status === 'CANCELLED' ? 'Already cancelled: end the access now instead of at the period end' : 'End the subscription, at the period end or now. Nothing undoes it.')}
            onClick={() => setCancelling(true)}>{sub.status === 'CANCELLED' ? 'Stop access now' : 'Cancel subscription'}</Button>
        </div>
      )}>
        <Rows>
          <Row label="Subscription number" value={sub.subscriptionNo} />
          <Row label="Billed" value={cycleLabel[sub.billingCycle] ?? sub.billingCycle} />
          <Row label="Renews on its own" value={sub.autoRenew == null ? null : (sub.autoRenew ? 'Yes' : 'No')} />
          <Row label="Current period" value={`${shortDate(sub.currentPeriodStart)} to ${shortDate(sub.currentPeriodEnd)}`} />
          <Row label="Time left" value={timeLeft} />
          <Row label="Still the live row" value={sub.current == null ? null : (sub.current ? 'Yes' : 'No, closed')} />
          <Row label="This school pays" value={`${price(sub.contractedPrice, sub.currencyCode)} per period`} />
          <Row label="Currency" value={sub.currencyCode} />
          <Row label="Discount" value={sub.hasDiscount ? 'Yes, below the plan\'s list price' : 'No, the list price'} />
          <Row label="Most students" value={sub.maxStudents == null ? 'Unlimited' : num(sub.maxStudents)} />
          <Row label="Most staff accounts" value={sub.maxUsers == null ? 'Unlimited' : num(sub.maxUsers)} />
          <Row label="Limits agreed separately" value={sub.hasLimitOverrides ? 'Yes, these differ from the plan' : 'No, the plan\'s own limits'} />
          <Row label="Billing reference" value={sub.billingCustomerReference} />
          <Row label="Last change" value={sub.reasonForChanges} />
        </Rows>
        {sub.note && <p className="border-t border-gray-200 px-5 py-4 text-sm text-gray-600">{sub.note}</p>}
      </Card>

      {/* plan_definitions — the plan the subscription points at */}
      <Card title="Plan" action={<Chip tone={planStatusTone[sub.planStatus] ?? 'neutral'}>{planStatusLabel[sub.planStatus] ?? sub.planStatus}</Chip>}>
        <div className="flex flex-wrap items-center gap-4 px-5 pb-5">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><Package size={22} /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-base font-semibold">{sub.planName}</h3>
              {sub.planRetired && <Chip tone="warn">No longer sold</Chip>}
            </div>
            <div className="mt-0.5 text-sm text-gray-600">
              <Link to={`${base}/plans/${sub.planCode}`} className="hover:underline">{sub.planCode}</Link>
            </div>
          </div>
        </div>
        <Rows>
          <Row label="List price" value={price(sub.planListPrice, sub.currencyCode)} />
          <Row label="Plan status" value={planStatusLabel[sub.planStatus] ?? sub.planStatus} />
          <Row label="Features" value={num(features.length)} />
        </Rows>
        {features.length === 0 ? (
          <p className="border-t border-gray-200 px-5 py-4 text-sm text-gray-400">No features.</p>
        ) : (
          <div className="border-t border-gray-200">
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
          </div>
        )}
      </Card>

      {editing && <EditSubscriptionDialog schoolId={schoolId} subscription={sub} onClose={() => setEditing(false)} />}
      {changing && <ChangePlanDialog schoolId={schoolId} subscription={sub} onClose={closeChange} onDone={planChanged} />}
      {renewing && <RenewSubscriptionDialog schoolId={schoolId} subscription={sub} onClose={() => setRenewing(false)} />}
      {suspending && <SuspendSubscriptionDialog schoolId={schoolId} subscription={sub} onClose={closeSuspend} onDone={suspended} />}
      {resuming && <ResumeSubscriptionDialog schoolId={schoolId} subscription={sub} onClose={closeResume} onDone={resumed} />}
      {cancelling && <CancelSubscriptionDialog schoolId={schoolId} subscription={sub} onClose={() => setCancelling(false)} />}
    </div>
  )
}

/** schools — who this is, from the list row already kept, or the school record when opened by a direct link. */
function SchoolSection({ school }) {
  const place = school ? [school.city, countryName(school.countryCode)].filter(Boolean).join(', ') : ''
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white px-6 py-5">
      <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><SchoolIcon size={26} /></div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate text-lg font-semibold">{school?.schoolName ?? 'School'}</h2>
          {school?.status && <Chip tone={schoolStatusTone[school.status] ?? 'neutral'}>{schoolStatusLabel[school.status] ?? school.status}</Chip>}
        </div>
        {school && (
          <div className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-gray-600">
            <span>{school.subdomain}.orbitsphere.in</span>
            {school.accountHolderName && <span>{school.accountHolderName}</span>}
            {(school.emailAddress || school.phoneNumber) && <span>{school.emailAddress || school.phoneNumber}</span>}
            {place && <span>{place}</span>}
            {school.createdAt && <span>Joined {shortDate(school.createdAt)}</span>}
          </div>
        )}
      </div>
      {school?.schoolId && (
        <Link to={`${base}/schools/${school.schoolId}`} className="text-sm font-medium text-orange-700 hover:underline">School record</Link>
      )}
    </div>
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

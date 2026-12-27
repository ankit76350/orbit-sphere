import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { Archive, ArrowLeft, Eye, EyeOff, ListChecks, Package, Pencil, RefreshCw, Rocket } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import EditPlanDialog from '../components/EditPlanDialog.jsx'
import PlanFeaturesDialog from '../components/PlanFeaturesDialog.jsx'
import PublishPlanDialog from '../components/PublishPlanDialog.jsx'
import RetirePlanDialog from '../components/RetirePlanDialog.jsx'
import PlanAvailabilityDialog from '../components/PlanAvailabilityDialog.jsx'
import { num, price, shortDate } from '../lib/format.js'
import { metricWord, overageLabel } from '../lib/planFeatures.js'
import { base } from '../nav.js'
import { loadPlan, selectPlan, selectPlanOne } from '../redux/plans/plansSlice.js'

const statusLabel = { DRAFT: 'Draft', ACTIVE: 'On sale', RETIRED: 'Retired' }
const statusTone = { DRAFT: 'neutral', ACTIVE: 'good', RETIRED: 'warn' }
const cycleWord = { MONTHLY: 'month', QUARTERLY: 'quarter', HALF_YEARLY: 'half year', YEARLY: 'year', CUSTOM: 'custom period' }

/**
 * One plan in full (plans #10), and everything that can be done to it: while it is a draft, edit
 * its details (#2), set its features (#3), publish it (#4); at any time, put it on or take it off
 * the public list (#7) and retire it (#6). Once published or retired the draft buttons are greyed
 * out with the reason rather than hidden.
 */
export default function PlanDetail() {
  const { code } = useParams()
  const dispatch = useDispatch()
  const one = useSelector(selectPlanOne)
  const plan = useSelector(selectPlan(code))
  const [doing, setDoing] = useState(null) // 'edit' | 'features' | 'publish' | 'retire' | 'availability'

  useEffect(() => { dispatch(loadPlan({ code })) }, [dispatch, code])

  const mine = one.key === code
  const loading = mine && one.status === 'loading'

  if (!plan && mine && one.status === 'failed') {
    const missing = one.errorCode === 'PLAN_NOT_FOUND'
    return (
      <div className="flex flex-col gap-5">
        <BackLink />
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-gray-600">{missing ? `There is no plan with the code ${code}.` : <span className="text-red-700">{one.error}</span>}</p>
            {!missing && <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadPlan({ code, force: true }))}>Try again</Button>}
          </div>
        </Card>
      </div>
    )
  }
  if (!plan) {
    return (
      <div className="flex flex-col gap-5">
        <BackLink />
        <p className="py-16 text-center text-sm text-gray-400">Loading the plan…</p>
      </div>
    )
  }

  const draft = plan.status === 'DRAFT'
  const features = plan.features ?? []
  // Why the three buttons are greyed out, said next to them rather than hidden with them.
  const locked = draft ? null
    : plan.status === 'ACTIVE' ? 'This plan is published, so it is fixed: nothing on it can change, and it is already on sale. A new price or new features means a new plan with a new code; the name can stay the same.'
    : 'This plan is retired, so it cannot change and cannot be sold again. Schools already on it keep it.'
  const noFeatures = features.length === 0
  const retired = plan.status === 'RETIRED'
  const listed = Boolean(plan.publiclyAvailable)
  // A retired plan cannot be put on the list (nobody could buy it), but it can be taken off.
  const cannotList = retired && !listed ? 'This plan is retired, so it cannot go on the public list: nobody can buy it.' : null

  return (
    <div className={`flex flex-col gap-5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between">
        <BackLink />
        <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
          onClick={() => dispatch(loadPlan({ code, force: true }))}>Refresh</Button>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white px-6 py-5">
        <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><Package size={26} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{plan.name}</h2>
            <Chip tone={statusTone[plan.status] ?? 'neutral'}>{statusLabel[plan.status] ?? plan.status}</Chip>
            {plan.status === 'ACTIVE' && (plan.publiclyAvailable ? <Chip tone="info">On the public list</Chip> : <Chip>Private quote</Chip>)}
          </div>
          <div className="mt-0.5 text-sm text-gray-600">{plan.planCode}</div>
          {plan.description && <p className="mt-2 max-w-2xl text-sm text-gray-600">{plan.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={Pencil} disabled={!draft} title={locked ?? 'Change the name, price, cycle or limits'} className="disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => setDoing('edit')}>Edit details</Button>
          <Button variant="secondary" icon={ListChecks} disabled={!draft} title={locked ?? 'Choose what this plan includes'} className="disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => setDoing('features')}>Set features</Button>
          <Button icon={Rocket} disabled={!draft || noFeatures} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={locked ?? (noFeatures ? 'Set its features first: a plan with none cannot be published' : 'Put it on sale. This cannot be undone')}
            onClick={() => setDoing('publish')}>Publish</Button>
          <Button variant="secondary" icon={listed ? EyeOff : Eye} disabled={Boolean(cannotList)} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={cannotList ?? (listed ? 'Take it off the pricing page. It can still be sold privately' : 'Show it on the pricing page so schools can pick it')}
            onClick={() => setDoing('availability')}>{listed ? 'Take off public list' : 'Put on public list'}</Button>
          <Button variant="secondary" icon={Archive} disabled={retired} className="disabled:cursor-not-allowed disabled:opacity-40"
            title={retired ? 'Already retired' : (draft ? 'Withdraw this draft for good. Its code stays taken' : 'Stop selling it. Schools already on it keep it. This cannot be undone')}
            onClick={() => setDoing('retire')}>{draft ? 'Withdraw' : 'Retire'}</Button>
        </div>
      </div>

      {draft && (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Still a draft: nobody can buy it. {noFeatures ? 'Publish is greyed out until it has features: set them first.' : 'Publish it when the details and features are right.'}
        </div>
      )}

      <Card title="Price and limits">
        <Rows>
          <Row label="Price" value={`${price(plan.listPrice, plan.currencyCode)} per ${cycleWord[plan.billingCycle] ?? plan.billingCycle?.toLowerCase()}`} />
          <Row label="Currency" value={plan.currencyCode} />
          <Row label="Most students" value={plan.maxStudents == null ? 'Unlimited' : num(plan.maxStudents)} />
          <Row label="Most staff accounts" value={plan.maxUsers == null ? 'Unlimited' : num(plan.maxUsers)} />
          <Row label="On sale from" value={plan.effectiveFrom ? shortDate(plan.effectiveFrom) : (draft ? 'Decided when published' : 'Now')} />
          <Row label="Until" value={plan.effectiveUntil ? shortDate(plan.effectiveUntil) : 'No end'} />
        </Rows>
      </Card>

      <Card title={`Features (${num(features.length)})`} action={draft && <button type="button" onClick={() => setDoing('features')} className="text-sm font-medium text-orange-700 hover:underline">Change</button>}>
        {features.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-400">None yet. A plan with no features cannot be published.</p>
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

      <Card title="History">
        <Rows>
          <Row label="Created" value={shortDate(plan.createdAt)} />
          <Row label="Last changed" value={shortDate(plan.updatedAt)} />
        </Rows>
      </Card>

      {/* school_subscriptions — the one fact here that is not the plan's own */}
      <Card title="Subscriptions">
        <Rows>
          <Row label="Schools ever on this plan" value={num(plan.schoolsOnThisPlan ?? 0)} />
        </Rows>
        {plan.note && <p className="border-t border-gray-200 px-5 py-4 text-sm text-gray-600">{plan.note}</p>}
      </Card>

      {doing === 'edit' && <EditPlanDialog plan={plan} onClose={() => setDoing(null)} />}
      {doing === 'features' && <PlanFeaturesDialog plan={plan} onClose={() => setDoing(null)} />}
      {doing === 'publish' && <PublishPlanDialog plan={plan} onClose={() => setDoing(null)} />}
      {doing === 'retire' && <RetirePlanDialog plan={plan} onClose={() => setDoing(null)} />}
      {doing === 'availability' && <PlanAvailabilityDialog plan={plan} onClose={() => setDoing(null)} />}
    </div>
  )
}

function BackLink() {
  return (
    <Link to={`${base}/plans`} className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
      <ArrowLeft size={16} /> All plans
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

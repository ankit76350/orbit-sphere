import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Package, RefreshCw } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import { num, price, shortDate } from '../lib/format.js'
import { base } from '../nav.js'
import { loadVersions, selectPlanHistory, selectPlanVersions } from '../redux/plans/plansSlice.js'

const statusLabel = { DRAFT: 'Draft', ACTIVE: 'On sale', RETIRED: 'Retired' }
const statusTone = { DRAFT: 'neutral', ACTIVE: 'good', RETIRED: 'warn' }

/**
 * One plan family, every version of it newest first (plans #9): how the price moved and how many
 * schools are on each version. Not paged; a plan has versions, not thousands of them.
 */
export default function PlanVersions() {
  const { code } = useParams()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const history = useSelector(selectPlanHistory)
  const plan = useSelector(selectPlanVersions(code))

  useEffect(() => { dispatch(loadVersions({ code })) }, [dispatch, code])

  const mine = history.code === code
  const loading = mine && history.status === 'loading'

  if (!plan && mine && history.status === 'failed') {
    const missing = history.errorCode === 'PLAN_NOT_FOUND'
    return (
      <div className="flex flex-col gap-5">
        <BackLink />
        <Card>
          <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
            <p className="text-sm text-gray-600">{missing ? 'There is no plan with this code.' : <span className="text-red-700">{history.error}</span>}</p>
            {!missing && <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadVersions({ code, force: true }))}>Try again</Button>}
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

  return (
    <div className={`flex flex-col gap-5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-between">
        <BackLink />
        <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
          onClick={() => dispatch(loadVersions({ code, force: true }))}>Refresh</Button>
      </div>

      <div className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white px-6 py-5">
        <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><Package size={26} /></div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{plan.name}</h2>
          <div className="mt-0.5 text-sm text-gray-600">
            {plan.planCode} · {num(plan.versionCount)} {plan.versionCount === 1 ? 'version' : 'versions'}
          </div>
        </div>
      </div>

      {plan.note && (
        <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">{plan.note}</div>
      )}

      <Card title="Versions, newest first">
        <Table
          keyField="planVersion"
          rows={plan.versions}
          onRowClick={(r) => navigate(`${base}/plans/${code}/versions/${r.planVersion}`)}
          columns={[
            { key: 'version', label: 'Version', render: (r) => (
              <div>
                <Link to={`${base}/plans/${code}/versions/${r.planVersion}`} className="font-medium hover:underline">Version {r.planVersion}</Link>
                {r.name && r.name !== plan.name && <div className="text-xs text-gray-400">{r.name}</div>}
              </div>
            ) },
            { key: 'status', label: 'Status', render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Chip tone={statusTone[r.status] ?? 'neutral'}>{statusLabel[r.status] ?? r.status}</Chip>
                {!r.publiclyAvailable && <Chip>Private</Chip>}
              </div>
            ) },
            { key: 'price', label: 'Price', align: 'right', render: (r) => (
              <div>
                <div>{price(r.listPrice, r.currencyCode)}</div>
                <PriceChange amount={r.priceChangeFromPrevious} currency={r.currencyCode} />
              </div>
            ) },
            { key: 'features', label: 'Features', align: 'right', render: (r) => num(r.featureCount ?? 0) },
            { key: 'schools', label: 'Schools on it', align: 'right', render: (r) => num(r.schoolsOnThisVersion ?? 0) },
            { key: 'from', label: 'Sold from', align: 'right', render: (r) => (
              <div>
                <div>{r.effectiveFrom ? shortDate(r.effectiveFrom) : <span className="text-gray-400">Not yet</span>}</div>
                {r.effectiveUntil && <div className="text-xs text-gray-400">until {shortDate(r.effectiveUntil)}</div>}
              </div>
            ) },
          ]}
        />
      </Card>
    </div>
  )
}

/** "+₹5,000 from before" or "−₹1,000 from before"; nothing on the first version. */
function PriceChange({ amount, currency }) {
  if (amount == null) return null
  const n = Number(amount)
  if (n === 0) return <div className="text-xs text-gray-400">Same as before</div>
  const sign = n > 0 ? '+' : '−'
  return <div className={`text-xs ${n > 0 ? 'text-amber-700' : 'text-green-700'}`}>{sign}{price(Math.abs(n), currency)} from before</div>
}

function BackLink() {
  return (
    <Link to={`${base}/plans`} className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
      <ArrowLeft size={16} /> All plans
    </Link>
  )
}

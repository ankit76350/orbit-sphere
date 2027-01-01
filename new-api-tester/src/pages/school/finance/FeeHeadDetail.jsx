import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Button, Card } from '../../../components/ui/Kit.jsx'
import { screenPath } from '../../../paths.js'
import { readableDateTime } from '../../../lib/dates.js'

/**
 * One fee head, on its own page: /school-finance/fee-heads/{feeHeadDocsId} — finance #3.
 *
 * The id in the address is sent as typed, so a made-up or malformed one shows the 404 here.
 * #4 (edit) is planned.
 */
export default function FeeHeadDetail() {
  const { call } = useApi()
  const { environment } = useApiState()
  const navigate = useNavigate()
  const { id } = useParams()

  const [head, setHead] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const answer = await call('get-fee-head', { label: 'One fee head', pathParams: { feeHeadDocsId: id ?? '' } })
    setLoading(false)
    if (answer.ok) { setHead(answer.bodyJson); setProblem(null) } else { setHead(null); setProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, id])

  useEffect(() => { load() }, [load])

  const yesNo = (value) => (value ? <Badge tone="good">yes</Badge> : <Badge>no</Badge>)

  return (
    <div className="page stack">
      <div className="toolbar">
        <div>
          <h1 className="page-title">{head?.name ?? 'Fee head'}</h1>
          <p className="muted">{head ? `${head.headCode} · ${head.category}` : id}</p>
        </div>
        <span className="toolbar-spacer" />
        <Button icon={ArrowLeft} onClick={() => navigate(screenPath('school', 'finance', 'fee-heads'))}>Fee heads</Button>
        <EndpointTag id="get-fee-head" name="Fee head" pathParams={{ feeHeadDocsId: id }} />
        <Button icon={RefreshCw} onClick={load} busy={loading}>Refresh</Button>
      </div>

      {problem ? (
        <Card title={problem.bodyJson?.code ?? `The server answered ${problem.status}`}>
          <pre className="resp-body">{problem.bodyJson?.message ?? problem.bodyText}</pre>
        </Card>
      ) : null}

      {head ? (
        <Card title="The fee head" description="What the school charges for, as a setting. A fee structure decides what each class really pays.">
          <div className="table-scroll">
            <table className="data-table">
              <tbody>
                <tr><th>Code</th><td><b>{head.headCode}</b></td></tr>
                <tr><th>Name</th><td>{head.name}</td></tr>
                <tr><th>Description</th><td>{head.description ?? <span className="muted">—</span>}</td></tr>
                <tr><th>Category</th><td>{head.category}</td></tr>
                <tr><th>How often</th><td>{head.frequency}</td></tr>
                <tr><th>Starting amount</th><td>{head.defaultAmount != null ? `${head.currencyCode} ${head.defaultAmount}` : <span className="muted">none</span>}</td></tr>
                <tr><th>Tax</th><td>{head.taxable ? `${head.taxRatePercent}%` : <span className="muted">no tax</span>}</td></tr>
                <tr><th>Refundable</th><td>{yesNo(head.refundable)}</td></tr>
                <tr><th>Discount allowed</th><td>{yesNo(head.concessionAllowed)}</td></tr>
                <tr><th>Most discount a year</th><td>{head.maximumConcessionPerYear != null ? `${head.currencyCode} ${head.maximumConcessionPerYear}` : <span className="muted">no limit</span>}</td></tr>
                <tr><th>Late fee can be added</th><td>{yesNo(head.lateFeeApplicable)}</td></tr>
                <tr><th>Sort order</th><td className="mono">{head.sortOrder}</td></tr>
                <tr><th>Switched on</th><td>{head.active ? <Badge tone="good">on</Badge> : <Badge tone="warn">off</Badge>}</td></tr>
                <tr><th>Added</th><td>{readableDateTime(head.createdAt)}</td></tr>
                <tr><th>Last changed</th><td>{readableDateTime(head.updatedAt)}</td></tr>
                <tr><th>Version</th><td className="mono">{head.version}</td></tr>
                <tr><th>Id</th><td className="mono muted">{head.feeHeadDocsId}</td></tr>
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Card title="Planned" description="Nothing here calls the backend yet.">
        <p className="muted"><span className="mono">#4 PATCH /schools/current/fee-heads/{'{feeHeadDocsId}'}</span> — edit the name, amount, tax and flags, or switch it off.</p>
      </Card>
    </div>
  )
}

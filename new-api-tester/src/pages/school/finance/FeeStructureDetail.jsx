import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Button, Card } from '../../../components/ui/Kit.jsx'
import { screenPath } from '../../../paths.js'
import { readableDateTime } from '../../../lib/dates.js'

/**
 * One fee structure, on its own page: /school-finance/fee-structures/{feeStructureDocsId} —
 * finance #7, under THE YEAR SELECTED IN THE NAVBAR.
 *
 * ONE SECTION PER COLLECTION, parent first: the plan (fee_structures), the class (school_classes),
 * the lines with their heads (fee_heads), and the parts with the bills each has made
 * (fee_invoices, counted). The id in the address is sent as typed, so a made-up or another
 * year's id shows the 404 here.
 */

const PLANNED = [
  ['#8', 'PATCH …/fee-structures/{feeStructureDocsId}', 'Edit a draft. Lines and parts sent whole. Refused once switched on.'],
  ['#9', 'POST …/{feeStructureDocsId}/activate', 'Switch it on, so it can make bills. The parts must add up.'],
  ['#10', 'POST …/{feeStructureDocsId}/new-version', 'Change the fees mid-year as a new draft.'],
  ['#11', 'POST …/{feeStructureDocsId}/retire', 'Stop using it. Old bills stay.'],
  ['#12', 'POST …/installments/{installmentNo}/generate', 'Make the bills for one part.'],
]

export default function FeeStructureDetail() {
  const { call } = useApi()
  const { environment, actingAcademicYear } = useApiState()
  const navigate = useNavigate()
  const { id } = useParams()
  const year = actingAcademicYear ?? ''

  const [plan, setPlan] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const answer = await call('get-fee-structure', { label: 'One fee structure', pathParams: { year, feeStructureDocsId: id ?? '' } })
    setLoading(false)
    if (answer.ok) { setPlan(answer.bodyJson); setProblem(null) } else { setPlan(null); setProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, year, id])

  useEffect(() => { load() }, [load])

  const tone = (status) => (status === 'ACTIVE' ? 'good' : status === 'DRAFT' ? undefined : 'warn')

  return (
    <div className="page stack">
      <div className="toolbar">
        <div>
          <h1 className="page-title">{plan?.name ?? 'Fee structure'}</h1>
          <p className="muted">{plan ? `${plan.structureCode} · ${plan.academicYear}` : id}</p>
        </div>
        <span className="toolbar-spacer" />
        <Button icon={ArrowLeft} onClick={() => navigate(screenPath('school', 'finance', 'fee-structures'))}>Fee structures</Button>
        <EndpointTag id="get-fee-structure" name="Fee structure" pathParams={{ year, feeStructureDocsId: id }} />
        <Button icon={RefreshCw} onClick={load} busy={loading}>Refresh</Button>
      </div>

      {problem ? (
        <Card title={problem.bodyJson?.code ?? `The server answered ${problem.status}`}>
          <pre className="resp-body">{problem.bodyJson?.message ?? problem.bodyText}</pre>
        </Card>
      ) : null}

      {plan ? (
        <>
          <Card title="The fee structure" description="The plan itself. A draft is switched on (#9) before it can make bills.">
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  <tr><th>Code</th><td><b>{plan.structureCode}</b></td></tr>
                  <tr><th>Name</th><td>{plan.name}</td></tr>
                  <tr><th>Year</th><td>{plan.academicYear}</td></tr>
                  <tr><th>Status</th><td><Badge tone={tone(plan.status)}>{plan.status}</Badge></td></tr>
                  <tr><th>Year's total</th><td>{plan.currencyCode} {plan.annualTotal}</td></tr>
                  <tr><th>Bills between</th><td>{plan.effectiveFrom} and {plan.effectiveUntil}</td></tr>
                  {plan.changeReason ? <tr><th>Why the fees changed</th><td>{plan.changeReason}</td></tr> : null}
                  {plan.supersededByStructureDocsId ? <tr><th>Replaced by</th><td className="mono">{plan.supersededByStructureDocsId}</td></tr> : null}
                  <tr><th>Added</th><td>{readableDateTime(plan.createdAt)}</td></tr>
                  <tr><th>Last changed</th><td>{readableDateTime(plan.updatedAt)}</td></tr>
                  <tr><th>Version</th><td className="mono">{plan.version}</td></tr>
                  <tr><th>Id</th><td className="mono muted">{plan.feeStructureDocsId}</td></tr>
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="The class" description="From school_classes. Absent when the plan is for every class in the year.">
            {plan.classDocsId ? <p><b>{plan.className ?? <span className="muted">name not found</span>}</b> <span className="mono muted">{plan.classDocsId}</span></p> : <p className="muted">Every class in the year.</p>}
          </Card>

          <Card title="The lines, with their fee heads" description="What is charged. The head's code and name come from fee_heads; the yearly amount is the amount times how many times a year it comes round.">
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>#</th><th>Fee head</th><th>Amount</th><th>How often</th><th>Times a year</th><th>Yearly</th><th>Flags</th><th>Remarks</th></tr></thead>
                <tbody>
                  {plan.lines.map((l) => (
                    <tr key={l.lineNo}>
                      <td className="mono">{l.lineNo}</td>
                      <td><b>{l.feeHeadCode ?? <span className="muted">head not found</span>}</b> {l.feeHeadName}<div className="mono muted">{l.feeHeadDocsId}</div></td>
                      <td>{l.amount}</td><td>{l.frequency}</td><td className="mono">{l.timesAYear}</td><td>{l.yearlyAmount}</td>
                      <td>{l.mandatory ? <Badge>must pay</Badge> : <Badge tone="warn">optional</Badge>} {l.concessionAllowed ? <Badge>discount allowed</Badge> : <Badge tone="warn">no discount</Badge>}</td>
                      <td>{l.remarks ?? <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="The parts, with the bills each has made" description="When it is paid. Bills made is counted in fee_invoices, voided ones left out; it stays 0 until #12 makes bills.">
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>#</th><th>Label</th><th>Due</th><th>Bills go out</th><th>Share %</th><th>Fixed</th><th>Grace days</th><th>Late fee</th><th>Term</th><th>Bills made</th></tr></thead>
                <tbody>
                  {plan.installments.map((p) => (
                    <tr key={p.installmentNo}>
                      <td className="mono">{p.installmentNo}</td><td>{p.label}</td><td>{p.dueDate}</td><td>{p.invoiceDate ?? <span className="muted">—</span>}</td>
                      <td>{p.sharePercent ?? <span className="muted">—</span>}</td><td>{p.fixedAmount ?? <span className="muted">—</span>}</td>
                      <td>{p.graceDays ?? <span className="muted">—</span>}</td><td>{p.lateFeeAmount ?? <span className="muted">—</span>}</td>
                      <td className="mono muted">{p.termDocsId ?? '—'}</td>
                      <td className="mono">{p.invoiceCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}

      <Card title="Planned" description="What this page will do next, in the order the README builds them.">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>#</th><th>Endpoint</th><th>What it is for</th></tr></thead>
            <tbody>
              {PLANNED.map(([no, path, what]) => (
                <tr key={no}><td className="mono">{no}</td><td className="mono">{path}</td><td>{what}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

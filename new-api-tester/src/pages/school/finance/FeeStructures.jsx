import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Button, Card, Empty, Field, Input, Modal, ModalAnswer } from '../../../components/ui/Kit.jsx'
import Select from '../../../components/ui/Select.jsx'

/**
 * School / Finance: what one class pays in one year, and when. Finance #6 lists the plans of THE
 * YEAR SELECTED IN THE NAVBAR, by code with the newest of a code first, filtered by class, status
 * and a word; #5 drafts one. #7 to #11 are planned.
 *
 * The fee heads and the classes of the year are read once so a line's head and the class can be
 * picked by name; the id is what gets sent. Nothing is disabled, so a code with a space, a part due
 * outside the year, or a share mixed with a fixed amount can be sent on purpose. To send a made-up
 * head id, use the catalogue case.
 */

const FREQUENCIES = ['', 'ONE_TIME', 'MONTHLY', 'BI_MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'ON_DEMAND']
// '' means the box is left out, so the backend's own default is what gets tested.
const YES_NO = ['', 'true', 'false']
const STATUSES = ['', 'DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'SUPERSEDED', 'RETIRED']
const SORTS = ['', 'structureCode', 'name', 'status', 'annualTotal,desc', 'effectiveFrom', 'createdAt,desc', 'updatedAt,desc']

const PLANNED = [
  ['#7', 'GET /academic-years/{year}/fee-structures/{feeStructureDocsId}', 'One structure, with bills made per part.'],
  ['#8', 'PATCH /academic-years/{year}/fee-structures/{feeStructureDocsId}', 'Edit a draft. Refused once switched on.'],
  ['#9', 'POST …/{feeStructureDocsId}/activate', 'Switch it on, so it can make bills. The parts must add up.'],
  ['#10', 'POST …/{feeStructureDocsId}/new-version', 'Change the fees mid-year as a new draft.'],
  ['#11', 'POST …/{feeStructureDocsId}/retire', 'Stop using it. Old bills stay.'],
]

const emptyLine = () => ({ feeHeadDocsId: '', amount: '', frequency: '', mandatory: '', concessionAllowed: '', remarks: '' })
const emptyPart = (label, dueDate) => ({ label, termDocsId: '', dueDate, invoiceDate: '', sharePercent: '25', fixedAmount: '', graceDays: '', lateFeeAmount: '' })

export default function FeeStructures() {
  const { call } = useApi()
  const { environment, actingSubdomain, actingAcademicYear } = useApiState()
  const year = actingAcademicYear ?? ''

  const [heads, setHeads] = useState([])
  const [classes, setClasses] = useState([])
  const [lookupProblem, setLookupProblem] = useState(null)
  const [making, setMaking] = useState(false)
  const [saved, setSaved] = useState(null)

  const [classFilter, setClassFilter] = useState('')
  const [status, setStatus] = useState('')
  //! Typed, then SENT. `search` is what the last request used; `typed` is what the box holds.
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('')
  const [size, setSize] = useState('20')
  const [page, setPage] = useState(0)
  const [data, setData] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loading, setLoading] = useState(false)

  //! THE QUERY #6 IS SENT. An empty filter sends nothing at all.
  const query = useMemo(() => {
    const out = { page: String(page) }
    if (size.trim()) out.size = size.trim()
    if (classFilter) out.classDocsId = classFilter
    if (status) out.status = status
    if (search.trim()) out.search = search.trim()
    if (sort) out.sort = sort
    return out
  }, [page, size, classFilter, status, search, sort])

  const load = useCallback(async () => {
    if (!actingSubdomain || !year) return
    setLoading(true)
    const answer = await call('list-fee-structures', { label: `Fee structures of ${year}`, pathParams: { year }, query })
    setLoading(false)
    if (answer.ok) { setData(answer.bodyJson); setProblem(null) } else { setData(null); setProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year, query])

  useEffect(() => { load() }, [load])

  //! The heads and classes are read once per year, only to fill the pickers.
  const loadLookups = useCallback(async () => {
    if (!actingSubdomain) return
    const h = await call('list-fee-heads', { label: 'Fee heads for the pickers', query: { size: '100', active: 'true' } })
    if (h.ok) setHeads(h.bodyJson?.content ?? []); else setLookupProblem(h)
    if (!year) return
    const c = await call('list-school-classes', { label: `Classes in ${year}`, pathParams: { year }, query: { page: '0', size: '100' } })
    if (c.ok) setClasses(c.bodyJson?.content ?? []); else setLookupProblem(c)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year])

  useEffect(() => { loadLookups() }, [loadLookups])

  return (
    <div className="page stack">
      <div className="toolbar">
        <div>
          <h1 className="page-title">Fee structures</h1>
          <p className="muted">What one class pays in {year || 'the year in the navbar'}, and when. A structure starts as a draft and is switched on (#9) before it can make bills. Sign in on Global / Identity with the school open, and pick the year in the navbar.</p>
        </div>
        <span className="toolbar-spacer" />
        {/* The two reads that fill the pickers, so the page names everything it calls. */}
        <EndpointTag id="list-fee-heads" name="Fee heads" query={{ size: '100', active: 'true' }} />
        <EndpointTag id="list-school-classes" name="Classes" pathParams={{ year }} query={{ page: '0', size: '100' }} />
        <EndpointTag id="list-fee-structures" name="Fee structures" pathParams={{ year }} query={query} />
        <Button icon={RefreshCw} onClick={load} busy={loading}>Refresh</Button>
        <Button look="primary" icon={Plus} onClick={() => setMaking(true)}>Draft a fee structure</Button>
      </div>

      {lookupProblem ? (
        <Card title={lookupProblem.bodyJson?.code ?? `The server answered ${lookupProblem.status}`}>
          <pre className="resp-body">{lookupProblem.bodyJson?.message ?? lookupProblem.bodyText}</pre>
        </Card>
      ) : null}

      {making ? <AddFeeStructure year={year} heads={heads} classes={classes} onClose={() => setMaking(false)} onSaved={(answer) => { setSaved(answer); load() }} /> : null}

      <Card title="Filters" description="All optional. Empty sends nothing, so the backend's own defaults are what you see.">
        <div className="field-grid">
          <Field label="Class" hint="Empty returns every plan of the year, the ones for every class included.">
            <Select label="filter-class" value={classFilter} options={[{ value: '', label: 'any' }, ...classes.map((c) => ({ value: c.schoolClassId, label: c.name }))]} onChange={(v) => { setPage(0); setClassFilter(v) }} />
          </Field>
          <Field label="Status" hint="Sent as typed in the list; the backend takes any case.">
            <Select label="filter-status" value={status} options={STATUSES} onChange={(v) => { setPage(0); setStatus(v) }} />
          </Field>
          <Field label="Name or code contains" hint="Ignoring case.">
            <div className="picker-pair">
              <Input value={typed} placeholder="day" onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { setPage(0); setSearch(typed) } }} />
              <Button icon={Search} onClick={() => { setPage(0); setSearch(typed) }}>Search</Button>
            </div>
          </Field>
          <Field label="Sort" hint="Empty is code, then the newest of a code first. A field outside this list is 400 INVALID_SORT_FIELD: try it from the catalogue.">
            <Select label="filter-sort" value={sort} options={SORTS} onChange={(v) => { setPage(0); setSort(v) }} />
          </Field>
          <Field label="Page size" hint="At most 100. 500 is 400 INVALID_PAGE_SIZE.">
            <Input value={size} placeholder="20" onChange={(e) => { setPage(0); setSize(e.target.value) }} />
          </Field>
        </div>
      </Card>

      <Card title={data ? `${data.totalElements} fee structure${data.totalElements === 1 ? '' : 's'} in ${year}` : 'Fee structures'} description="Rows only: the lines and parts are on #7. The class name comes from the class list read for the pickers.">
        {problem ? (
          <>
            <div className="resp-head"><span className="resp-status" data-ok="false">{problem.bodyJson?.code ?? problem.status}</span></div>
            <pre className="resp-body">{problem.bodyJson?.fieldErrors ? JSON.stringify(problem.bodyJson.fieldErrors, null, 2) : (problem.bodyJson?.message ?? problem.bodyText)}</pre>
          </>
        ) : (data?.content ?? []).length === 0 && data ? (
          <Empty title="No fee structures" description="Nothing matches. Draft one with the button above." />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Code</th><th>Name</th><th>Class</th><th>Status</th><th>Year's total</th><th>Lines</th><th>Parts</th><th>Bills between</th><th>Version</th></tr>
              </thead>
              <tbody>
                {(data?.content ?? []).map((one) => (
                  <tr key={one.feeStructureDocsId}>
                    <td><b>{one.structureCode}</b><div className="mono muted">{one.feeStructureDocsId}</div></td>
                    <td>{one.name}</td>
                    <td>{one.classDocsId ? (classes.find((c) => c.schoolClassId === one.classDocsId)?.name ?? <span className="mono">{one.classDocsId}</span>) : <span className="muted">every class</span>}</td>
                    <td><Badge tone={one.status === 'ACTIVE' ? 'good' : one.status === 'DRAFT' ? undefined : 'warn'}>{one.status}</Badge></td>
                    <td>{one.currencyCode} {one.annualTotal}</td>
                    <td className="mono">{one.lineCount}</td>
                    <td className="mono">{one.installmentCount}</td>
                    <td>{one.effectiveFrom} to {one.effectiveUntil}</td>
                    <td className="mono">{one.version}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.totalPages > 1 ? (
          <div className="toolbar">
            <Button onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="muted">Page {data.page + 1} of {data.totalPages}</span>
            <Button onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        ) : null}
      </Card>

      {saved ? <SavedFeeStructure saved={saved} /> : null}

      <Card title="Planned" description="The rest of the fee structure group, in the order the README builds them.">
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

/* ------------------------------------------------------------ #5 make a draft */

function AddFeeStructure({ year, heads, classes, onClose, onSaved }) {
  const { call } = useApi()
  const [structureCode, setStructureCode] = useState('CLASS_5_DAY')
  const [name, setName] = useState('Class 5 day scholar fees')
  const [classDocsId, setClassDocsId] = useState('')
  const [currencyCode, setCurrencyCode] = useState('')
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [effectiveUntil, setEffectiveUntil] = useState('')
  const [lines, setLines] = useState([emptyLine()])
  const [parts, setParts] = useState([
    emptyPart('Term 1', '2026-04-10'), emptyPart('Term 2', '2026-07-10'), emptyPart('Term 3', '2026-10-10'), emptyPart('Term 4', '2027-01-10'),
  ])
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  // An empty box sends nothing, so the backend's own default is what gets tested.
  const number = (text) => (String(text).trim() === '' ? undefined : Number(text))
  const yesNo = (text) => (text === '' ? undefined : text === 'true')
  const text = (value) => (String(value).trim() === '' ? undefined : value)
  const put = (key, value) => (value === undefined ? {} : { [key]: value })

  const body = {
    structureCode,
    name,
    ...put('classDocsId', text(classDocsId)),
    ...put('currencyCode', text(currencyCode)),
    ...put('effectiveFrom', text(effectiveFrom)),
    ...put('effectiveUntil', text(effectiveUntil)),
    lines: lines.map((l) => ({
      feeHeadDocsId: l.feeHeadDocsId,
      ...put('amount', number(l.amount)),
      ...put('frequency', text(l.frequency)),
      ...put('mandatory', yesNo(l.mandatory)),
      ...put('concessionAllowed', yesNo(l.concessionAllowed)),
      ...put('remarks', text(l.remarks)),
    })),
    installments: parts.map((p) => ({
      label: p.label,
      ...put('termDocsId', text(p.termDocsId)),
      ...put('dueDate', text(p.dueDate)),
      ...put('invoiceDate', text(p.invoiceDate)),
      ...put('sharePercent', number(p.sharePercent)),
      ...put('fixedAmount', number(p.fixedAmount)),
      ...put('graceDays', number(p.graceDays)),
      ...put('lateFeeAmount', number(p.lateFeeAmount)),
    })),
  }

  const setLine = (i, key, value) => setLines(lines.map((l, n) => (n === i ? { ...l, [key]: value } : l)))
  const setPart = (i, key, value) => setParts(parts.map((p, n) => (n === i ? { ...p, [key]: value } : p)))

  const send = async () => {
    setSending(true)
    const answer = await call('create-fee-structure', { label: 'Make a fee structure draft', pathParams: { year }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onSaved(answer.bodyJson)
  }

  const headOptions = [{ value: '', label: 'pick a fee head' }, ...heads.map((h) => ({ value: h.feeHeadDocsId, label: `${h.headCode} · ${h.name}` }))]
  const classOptions = [{ value: '', label: 'every class in the year' }, ...classes.map((c) => ({ value: c.schoolClassId, label: c.name }))]

  //! A WRITE OPENS A SPLIT BOX: the boxes on the left, the JSON they make on the right, and the
  //! answer in its place once sent. The page shows the draft as soon as it is saved.
  return (
    <Modal
      open
      onClose={onClose}
      title="Draft a fee structure"
      description="The code is trimmed and upper-cased, unique in the year, and never changes. Lines say what is charged, each time the charge comes round; parts say when it is paid, in date order, every part by share or every part by fixed amount. Whether the parts add up is checked when it is switched on; the answer says now whether they do."
      endpoint={<EndpointTag id="create-fee-structure" name="Draft" look="primary" pathParams={{ year }} />}
      previewLabel={result ? 'THE ANSWER' : 'WHAT WILL BE SENT'}
      preview={result ? <ModalAnswer result={result} /> : body}
      footer={result?.ok
        ? <Button look="primary" onClick={onClose}>Done</Button>
        : <Button look="primary" icon={Plus} onClick={send} busy={sending}>Draft it</Button>}
    >
        <div className="field-grid">
          <Field label="Code" required hint="Letters, digits, underscores. A space is 400 FEE_STRUCTURE_CODE_INVALID; a code used in this year is 409 FEE_STRUCTURE_CODE_TAKEN.">
            <Input value={structureCode} placeholder="CLASS_5_DAY" onChange={(e) => setStructureCode(e.target.value)} />
          </Field>
          <Field label="Name" required hint="What staff read. Can be reworded any time.">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Class" hint="Empty means every class in the year. A class switched off is 409 CLASS_SWITCHED_OFF.">
            <Select label="classDocsId" value={classDocsId} options={classOptions} onChange={setClassDocsId} />
          </Field>
          <Field label="Currency" hint="Empty means INR.">
            <Input value={currencyCode} placeholder="INR" onChange={(e) => setCurrencyCode(e.target.value)} />
          </Field>
          <Field label="Bills from" hint="Empty means the year's first day. Outside the year is 400 EFFECTIVE_DATES_INVALID.">
            <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
          </Field>
          <Field label="Bills until" hint="Empty means the year's last day.">
            <Input type="date" value={effectiveUntil} onChange={(e) => setEffectiveUntil(e.target.value)} />
          </Field>
        </div>

        <h3 className="card-title">Lines: what is charged</h3>
        <p className="muted">The amount is what the class pays each time the charge comes round. The same head twice is 400 FEE_HEAD_REPEATED; a head switched off is 409; ON_DEMAND is 400 LINE_FREQUENCY_ON_DEMAND.</p>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>#</th><th>Fee head</th><th>Amount</th><th>How often</th><th>Must pay</th><th>Discount</th><th>Remarks</th><th /></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td className="mono">{i + 1}</td>
                  <td><Select label={`line-head-${i}`} value={l.feeHeadDocsId} options={headOptions} onChange={(v) => setLine(i, 'feeHeadDocsId', v)} /></td>
                  <td><Input value={l.amount} placeholder="2500" onChange={(e) => setLine(i, 'amount', e.target.value)} /></td>
                  <td><Select label={`line-freq-${i}`} value={l.frequency} options={FREQUENCIES} onChange={(v) => setLine(i, 'frequency', v)} /></td>
                  <td><Select label={`line-mand-${i}`} value={l.mandatory} options={YES_NO} onChange={(v) => setLine(i, 'mandatory', v)} /></td>
                  <td><Select label={`line-conc-${i}`} value={l.concessionAllowed} options={YES_NO} onChange={(v) => setLine(i, 'concessionAllowed', v)} /></td>
                  <td><Input value={l.remarks} onChange={(e) => setLine(i, 'remarks', e.target.value)} /></td>
                  <td><Button icon={Trash2} onClick={() => setLines(lines.filter((_, n) => n !== i))}>Remove</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="toolbar"><Button icon={Plus} onClick={() => setLines([...lines, emptyLine()])}>Add a line</Button></div>

        <h3 className="card-title">Parts: when it is paid</h3>
        <p className="muted">In date order, inside the year. Fill a share or a fixed amount, never both, and every part the same way: otherwise 400 INSTALLMENT_SPLIT_INVALID.</p>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>#</th><th>Label</th><th>Due date</th><th>Bills go out</th><th>Share %</th><th>Fixed amount</th><th>Grace days</th><th>Late fee</th><th>Term id</th><th /></tr></thead>
            <tbody>
              {parts.map((p, i) => (
                <tr key={i}>
                  <td className="mono">{i + 1}</td>
                  <td><Input value={p.label} onChange={(e) => setPart(i, 'label', e.target.value)} /></td>
                  <td><Input type="date" value={p.dueDate} onChange={(e) => setPart(i, 'dueDate', e.target.value)} /></td>
                  <td><Input type="date" value={p.invoiceDate} onChange={(e) => setPart(i, 'invoiceDate', e.target.value)} /></td>
                  <td><Input value={p.sharePercent} placeholder="25" onChange={(e) => setPart(i, 'sharePercent', e.target.value)} /></td>
                  <td><Input value={p.fixedAmount} placeholder="8500" onChange={(e) => setPart(i, 'fixedAmount', e.target.value)} /></td>
                  <td><Input value={p.graceDays} placeholder="7" onChange={(e) => setPart(i, 'graceDays', e.target.value)} /></td>
                  <td><Input value={p.lateFeeAmount} placeholder="100" onChange={(e) => setPart(i, 'lateFeeAmount', e.target.value)} /></td>
                  <td><Input value={p.termDocsId} placeholder="optional" onChange={(e) => setPart(i, 'termDocsId', e.target.value)} /></td>
                  <td><Button icon={Trash2} onClick={() => setParts(parts.filter((_, n) => n !== i))}>Remove</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="toolbar">
          <Button icon={Plus} onClick={() => setParts([...parts, emptyPart(`Part ${parts.length + 1}`, '')])}>Add a part</Button>
        </div>
    </Modal>
  )
}

/* ------------------------------------------------------------ the draft, one section per collection */

function SavedFeeStructure({ saved }) {
  return (
        <>
          <Card title={`Saved: ${saved.structureCode}`} description={saved.nextStep}>
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  <tr><th>Name</th><td>{saved.name}</td></tr>
                  <tr><th>Year</th><td>{saved.academicYear}</td></tr>
                  <tr><th>Status</th><td><Badge>{saved.status}</Badge></td></tr>
                  <tr><th>Year's total</th><td>{saved.currencyCode} {saved.annualTotal}</td></tr>
                  <tr><th>Bills between</th><td>{saved.effectiveFrom} and {saved.effectiveUntil}</td></tr>
                  <tr><th>Version</th><td className="mono">{saved.version}</td></tr>
                  <tr><th>Id</th><td className="mono muted">{saved.feeStructureDocsId}</td></tr>
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="The class" description="From school_classes. Absent when the plan is for every class.">
            {saved.classDocsId ? <p><b>{saved.className}</b> <span className="mono muted">{saved.classDocsId}</span></p> : <p className="muted">Every class in the year.</p>}
          </Card>
          <Card title="The lines, with their fee heads" description="The head's code and name come from fee_heads. Yearly amount is the amount times how many times a year it comes round.">
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>#</th><th>Head</th><th>Amount</th><th>How often</th><th>Times a year</th><th>Yearly</th><th>Flags</th><th>Remarks</th></tr></thead>
                <tbody>
                  {saved.lines.map((l) => (
                    <tr key={l.lineNo}>
                      <td className="mono">{l.lineNo}</td>
                      <td><b>{l.feeHeadCode}</b> {l.feeHeadName}<div className="mono muted">{l.feeHeadDocsId}</div></td>
                      <td>{l.amount}</td><td>{l.frequency}</td><td className="mono">{l.timesAYear}</td><td>{l.yearlyAmount}</td>
                      <td>{l.mandatory ? <Badge>must pay</Badge> : <Badge tone="warn">optional</Badge>} {l.concessionAllowed ? <Badge>discount allowed</Badge> : <Badge tone="warn">no discount</Badge>}</td>
                      <td>{l.remarks ?? <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="The parts">
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>#</th><th>Label</th><th>Due</th><th>Bills go out</th><th>Share %</th><th>Fixed</th><th>Grace days</th><th>Late fee</th><th>Term</th></tr></thead>
                <tbody>
                  {saved.installments.map((p) => (
                    <tr key={p.installmentNo}>
                      <td className="mono">{p.installmentNo}</td><td>{p.label}</td><td>{p.dueDate}</td><td>{p.invoiceDate ?? <span className="muted">—</span>}</td>
                      <td>{p.sharePercent ?? <span className="muted">—</span>}</td><td>{p.fixedAmount ?? <span className="muted">—</span>}</td>
                      <td>{p.graceDays ?? <span className="muted">—</span>}</td><td>{p.lateFeeAmount ?? <span className="muted">—</span>}</td>
                      <td className="mono muted">{p.termDocsId ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, Plus, RefreshCw, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Button, Card, Empty, Field, Input } from '../../../components/ui/Kit.jsx'
import Select from '../../../components/ui/Select.jsx'
import { detailPath } from '../../../paths.js'

/**
 * School / Finance: the things the school charges for. Finance #1 adds a fee head and #2 lists
 * them, in sortOrder, filtered by category, on or off, and a word in the name or code. Opening a
 * row is #3. #4 (edit) is planned.
 *
 * Needs somebody signed in with their school open: sign in on Global / Identity first. Nothing is
 * disabled, so every refusal (a code with a space, taxable with no rate, a code used twice, a sort
 * field that does not exist) can be sent on purpose.
 */

const CATEGORIES = ['TUITION', 'ADMISSION', 'EXAMINATION', 'TRANSPORT', 'HOSTEL', 'MESS', 'LIBRARY', 'LABORATORY', 'ACTIVITY', 'MATERIAL', 'DEPOSIT', 'LATE_FEE', 'FINE', 'OTHER']
const FREQUENCIES = ['ONE_TIME', 'MONTHLY', 'BI_MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'ON_DEMAND']
// '' means the box is left out, so the backend's own default is what gets tested.
const YES_NO = ['', 'true', 'false']
const SORTS = ['', 'sortOrder', 'sortOrder,desc', 'name', 'name,desc', 'headCode', 'category', 'createdAt,desc', 'updatedAt,desc']

const PLANNED = [
  ['#4', 'PATCH /schools/current/fee-heads/{feeHeadDocsId}', 'Edit the name, amount, tax and flags, or switch it off.'],
]

export default function FeeHeads() {
  const { call } = useApi()
  const { environment } = useApiState()
  const navigate = useNavigate()

  const [category, setCategory] = useState('')
  const [active, setActive] = useState('')
  //! Typed, then SENT. `search` is what the last request used; `typed` is what the box holds.
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('')
  const [size, setSize] = useState('20')
  const [page, setPage] = useState(0)
  const [data, setData] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loading, setLoading] = useState(false)

  //! THE QUERY #2 IS SENT. An empty filter sends nothing at all, so the size box can be typed
  //! over to send 500 and see INVALID_PAGE_SIZE.
  const query = useMemo(() => {
    const out = { page: String(page) }
    if (size.trim()) out.size = size.trim()
    if (category) out.category = category
    if (active) out.active = active
    if (search.trim()) out.search = search.trim()
    if (sort) out.sort = sort
    return out
  }, [page, size, category, active, search, sort])

  const load = useCallback(async () => {
    setLoading(true)
    const answer = await call('list-fee-heads', { label: "The school's fee heads", query })
    setLoading(false)
    if (answer.ok) { setData(answer.bodyJson); setProblem(null) } else { setData(null); setProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, query])

  useEffect(() => { load() }, [load])

  const rows = data?.content ?? []
  const runSearch = () => { setPage(0); setSearch(typed) }

  return (
    <div className="page stack">
      <div className="toolbar">
        <div>
          <h1 className="page-title">Fee heads</h1>
          <p className="muted">What the school charges for: tuition, transport, exam fee, library fine. Set up once, used every year. Sign in on Global / Identity with the school open first.</p>
        </div>
        <span className="toolbar-spacer" />
        <EndpointTag id="list-fee-heads" name="Fee heads" query={query} />
        <Button icon={RefreshCw} onClick={load} busy={loading}>Refresh</Button>
      </div>

      <AddFeeHead onAdded={load} />

      <Card title="Filters" description="All optional. Empty sends nothing, so the backend's own defaults are what you see.">
        <div className="field-grid">
          <Field label="Category" hint="Sent as typed in the list; the backend takes any case.">
            <Select label="filter-category" value={category} options={['', ...CATEGORIES]} onChange={(v) => { setPage(0); setCategory(v) }} />
          </Field>
          <Field label="Switched on" hint="Empty shows heads switched off as well.">
            <Select label="filter-active" value={active} options={YES_NO} onChange={(v) => { setPage(0); setActive(v) }} />
          </Field>
          <Field label="Name or code contains" hint="Ignoring case.">
            <div className="picker-pair">
              <Input value={typed} placeholder="late" onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') runSearch() }} />
              <Button icon={Search} onClick={runSearch}>Search</Button>
            </div>
          </Field>
          <Field label="Sort" hint="Empty is sortOrder then name. A field outside this list is 400 INVALID_SORT_FIELD: try it from the catalogue.">
            <Select label="filter-sort" value={sort} options={SORTS} onChange={(v) => { setPage(0); setSort(v) }} />
          </Field>
          <Field label="Page size" hint="At most 100. 500 is 400 INVALID_PAGE_SIZE.">
            <Input value={size} placeholder="20" onChange={(e) => { setPage(0); setSize(e.target.value) }} />
          </Field>
        </div>
      </Card>

      <Card title={data ? `${data.totalElements} fee head${data.totalElements === 1 ? '' : 's'}` : 'Fee heads'}>
        {problem ? (
          <>
            <div className="resp-head"><span className="resp-status" data-ok="false">{problem.bodyJson?.code ?? problem.status}</span></div>
            <pre className="resp-body">{problem.bodyJson?.message ?? problem.bodyText}</pre>
          </>
        ) : rows.length === 0 && data ? (
          <Empty title="No fee heads" description="Nothing matches. Add one with the form above." />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Order</th><th>Code</th><th>Name</th><th>Category</th><th>How often</th><th>Amount</th><th>Tax</th><th>Flags</th><th>Version</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((one) => (
                  <tr key={one.feeHeadDocsId}>
                    <td className="mono">{one.sortOrder}</td>
                    <td><b>{one.headCode}</b><div className="mono muted">{one.feeHeadDocsId}</div></td>
                    <td>{one.name}{one.description ? <div className="muted">{one.description}</div> : null}</td>
                    <td>{one.category}</td>
                    <td>{one.frequency}</td>
                    <td>{one.defaultAmount != null ? `${one.currencyCode} ${one.defaultAmount}` : <span className="muted">none</span>}</td>
                    <td>{one.taxable ? `${one.taxRatePercent}%` : <span className="muted">no tax</span>}</td>
                    <td>
                      {one.refundable ? <Badge tone="good">refundable</Badge> : null}{' '}
                      {one.concessionAllowed ? <Badge>discount allowed</Badge> : <Badge tone="warn">no discount</Badge>}{' '}
                      {one.lateFeeApplicable ? <Badge>late fee</Badge> : null}{' '}
                      {one.active ? <Badge tone="good">on</Badge> : <Badge tone="warn">off</Badge>}
                    </td>
                    <td className="mono">{one.version}</td>
                    <td>
                      <Button icon={ChevronRight} onClick={() => navigate(detailPath('school', 'finance', 'fee-heads', one.feeHeadDocsId))}>Open</Button>
                    </td>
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

      <Card title="Planned" description="Nothing here calls the backend yet.">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>#</th><th>Endpoint</th><th>What it is for</th></tr>
            </thead>
            <tbody>
              {PLANNED.map(([number, endpoint, purpose]) => (
                <tr key={number}>
                  <td>{number}</td>
                  <td className="mono">{endpoint}</td>
                  <td>{purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------ #1 add a fee head */

function AddFeeHead({ onAdded }) {
  const { call } = useApi()
  const [headCode, setHeadCode] = useState('TUITION')
  const [name, setName] = useState('Tuition Fee')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('TUITION')
  const [frequency, setFrequency] = useState('MONTHLY')
  const [defaultAmount, setDefaultAmount] = useState('2500')
  const [currencyCode, setCurrencyCode] = useState('')
  const [taxable, setTaxable] = useState('')
  const [taxRatePercent, setTaxRatePercent] = useState('')
  const [refundable, setRefundable] = useState('')
  const [concessionAllowed, setConcessionAllowed] = useState('')
  const [maximumConcessionPerYear, setMaximumConcessionPerYear] = useState('')
  const [lateFeeApplicable, setLateFeeApplicable] = useState('')
  const [sortOrder, setSortOrder] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  // An empty box sends nothing, so the backend's own default is what gets tested. A number box
  // is sent as a number, so "abc" becomes NaN and is dropped rather than sent as text.
  const number = (text) => (text.trim() === '' ? undefined : Number(text))
  const yesNo = (text) => (text === '' ? undefined : text === 'true')
  const body = {
    headCode,
    name,
    ...(description ? { description } : {}),
    category,
    frequency,
    ...(number(defaultAmount) !== undefined ? { defaultAmount: number(defaultAmount) } : {}),
    ...(currencyCode ? { currencyCode } : {}),
    ...(yesNo(taxable) !== undefined ? { taxable: yesNo(taxable) } : {}),
    ...(number(taxRatePercent) !== undefined ? { taxRatePercent: number(taxRatePercent) } : {}),
    ...(yesNo(refundable) !== undefined ? { refundable: yesNo(refundable) } : {}),
    ...(yesNo(concessionAllowed) !== undefined ? { concessionAllowed: yesNo(concessionAllowed) } : {}),
    ...(number(maximumConcessionPerYear) !== undefined ? { maximumConcessionPerYear: number(maximumConcessionPerYear) } : {}),
    ...(yesNo(lateFeeApplicable) !== undefined ? { lateFeeApplicable: yesNo(lateFeeApplicable) } : {}),
    ...(number(sortOrder) !== undefined ? { sortOrder: number(sortOrder) } : {}),
  }

  const send = async () => {
    setSending(true)
    const answer = await call('create-fee-head', { label: 'Add a fee head', body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onAdded(answer.bodyJson)
  }

  return (
    <Card
      title="Add a fee head"
      description="The code is trimmed and upper-cased: letters, digits and underscores only, and free in the school. Amounts keep two decimal places. A head with no tax drops any rate sent; one with no discount drops any yearly limit sent."
      action={<EndpointTag id="create-fee-head" name="Add" look="primary" />}
    >
      <div className="field-grid">
        <Field label="Code" required hint="Never renamed once a bill uses it. A space is 400 FEE_HEAD_CODE_INVALID; a code used here already is 409 FEE_HEAD_CODE_TAKEN.">
          <Input value={headCode} placeholder="TUITION" onChange={(e) => setHeadCode(e.target.value)} />
        </Field>
        <Field label="Name" required hint="What staff and parents read. Can be reworded any time.">
          <Input value={name} placeholder="Tuition Fee" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Category" required hint="For reports. A school cannot add one; it makes a new head.">
          <Select label="category" value={category} options={CATEGORIES} onChange={setCategory} />
        </Field>
        <Field label="How often" required hint="A fee structure can change it for one class.">
          <Select label="frequency" value={frequency} options={FREQUENCIES} onChange={setFrequency} />
        </Field>
        <Field label="Starting amount" hint="0 or more, at most two decimal places. The fee structure says what a class really pays.">
          <Input value={defaultAmount} placeholder="2500" onChange={(e) => setDefaultAmount(e.target.value)} />
        </Field>
        <Field label="Currency" hint="Left empty means INR. A code that does not exist is 400 INVALID_VALUE.">
          <Input value={currencyCode} placeholder="INR" onChange={(e) => setCurrencyCode(e.target.value)} />
        </Field>
        <Field label="Taxable" hint="Left empty means false. True with no rate is 400 TAX_RATE_REQUIRED.">
          <Select label="taxable" value={taxable} options={YES_NO} onChange={setTaxable} />
        </Field>
        <Field label="Tax rate %" hint="0 to 100, two places. Dropped when not taxable.">
          <Input value={taxRatePercent} placeholder="18" onChange={(e) => setTaxRatePercent(e.target.value)} />
        </Field>
        <Field label="Refundable" hint="Left empty means false.">
          <Select label="refundable" value={refundable} options={YES_NO} onChange={setRefundable} />
        </Field>
        <Field label="Discount allowed" hint="Left empty means true.">
          <Select label="concessionAllowed" value={concessionAllowed} options={YES_NO} onChange={setConcessionAllowed} />
        </Field>
        <Field label="Most discount a year" hint="0 or more. Dropped when no discount is allowed. Empty means no limit.">
          <Input value={maximumConcessionPerYear} placeholder="20000" onChange={(e) => setMaximumConcessionPerYear(e.target.value)} />
        </Field>
        <Field label="Late fee can be added" hint="Left empty means true.">
          <Select label="lateFeeApplicable" value={lateFeeApplicable} options={YES_NO} onChange={setLateFeeApplicable} />
        </Field>
        <Field label="Sort order" hint="0 or more. A smaller number comes first on lists and bills. Empty means 0.">
          <Input value={sortOrder} placeholder="10" onChange={(e) => setSortOrder(e.target.value)} />
        </Field>
        <Field label="Description" hint="Optional. When this charge is used." wide>
          <Input value={description} placeholder="Monthly teaching fee." onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
      <div className="toolbar">
        <span className="toolbar-spacer" />
        <Button look="primary" icon={Plus} onClick={send} busy={sending}>Add</Button>
      </div>
      {result ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok={result.ok ? 'true' : 'false'}>{result.ok ? `${result.status} ${result.bodyJson?.headCode}` : (result.bodyJson?.code ?? result.status)}</span></div>
          <pre className="resp-body">{result.ok ? JSON.stringify(result.bodyJson, null, 2) : (result.bodyJson?.fieldErrors ? JSON.stringify(result.bodyJson.fieldErrors, null, 2) : (result.bodyJson?.message ?? result.bodyText))}</pre>
        </div>
      ) : null}
    </Card>
  )
}

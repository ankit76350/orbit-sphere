import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Pencil, RefreshCw } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Button, Card, Field, Input, Modal, ModalAnswer } from '../../../components/ui/Kit.jsx'
import Select from '../../../components/ui/Select.jsx'
import { screenPath } from '../../../paths.js'
import { readableDateTime } from '../../../lib/dates.js'

/**
 * One fee head, on its own page: /school-finance/fee-heads/{feeHeadDocsId} — finance #3, and #4
 * edits it from here.
 *
 * The id in the address is sent as typed, so a made-up or malformed one shows the 404 here. The
 * edit box sends only the boxes you changed, plus the version, which is typed so a stale one can
 * be sent on purpose. There is no code box: the code never changes.
 */

const CATEGORIES = ['TUITION', 'ADMISSION', 'EXAMINATION', 'TRANSPORT', 'HOSTEL', 'MESS', 'LIBRARY', 'LABORATORY', 'ACTIVITY', 'MATERIAL', 'DEPOSIT', 'LATE_FEE', 'FINE', 'OTHER']
const FREQUENCIES = ['ONE_TIME', 'MONTHLY', 'BI_MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'ON_DEMAND']
const YES_NO = ['true', 'false']

export default function FeeHeadDetail() {
  const { call } = useApi()
  const { environment } = useApiState()
  const navigate = useNavigate()
  const { id } = useParams()

  const [head, setHead] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState(false)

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
        <Button look="primary" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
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

      {/* The answer is the whole head, so the page shows it the moment the save succeeds; Done
          and the X only close the box. */}
      {editing ? <EditFeeHead id={id} head={head} onClose={() => setEditing(false)} onSaved={(saved) => { setHead(saved); setProblem(null) }} /> : null}
    </div>
  )
}

/* ------------------------------------------------------------ #4 edit a fee head */

function EditFeeHead({ id, head, onClose, onSaved }) {
  const { call } = useApi()
  // EVERY BOX STARTS WITH WHAT THE HEAD HAS, the choice boxes too, and only a box that differs
  // from it is sent. The version box
  // starts with the current one and can be typed over to send a stale one on purpose.
  const [name, setName] = useState(head?.name ?? '')
  const [description, setDescription] = useState(head?.description ?? '')
  const [category, setCategory] = useState(head?.category ?? 'TUITION')
  const [frequency, setFrequency] = useState(head?.frequency ?? 'MONTHLY')
  const [defaultAmount, setDefaultAmount] = useState(head?.defaultAmount != null ? String(head.defaultAmount) : '')
  const [currencyCode, setCurrencyCode] = useState(head?.currencyCode ?? 'INR')
  const [taxable, setTaxable] = useState(String(head?.taxable ?? false))
  const [taxRatePercent, setTaxRatePercent] = useState(head?.taxRatePercent != null ? String(head.taxRatePercent) : '')
  const [refundable, setRefundable] = useState(String(head?.refundable ?? false))
  const [concessionAllowed, setConcessionAllowed] = useState(String(head?.concessionAllowed ?? true))
  const [maximumConcessionPerYear, setMaximumConcessionPerYear] = useState(head?.maximumConcessionPerYear != null ? String(head.maximumConcessionPerYear) : '')
  const [lateFeeApplicable, setLateFeeApplicable] = useState(String(head?.lateFeeApplicable ?? true))
  const [sortOrder, setSortOrder] = useState(head?.sortOrder != null ? String(head.sortOrder) : '')
  const [active, setActive] = useState(String(head?.active ?? true))
  const [version, setVersion] = useState(head?.version != null ? String(head.version) : '0')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  const was = (value) => (value != null ? String(value) : '')
  const changedText = (now, before) => (now !== was(before) ? now : undefined)
  const changedNumber = (now, before) => (now.trim() !== was(before) && now.trim() !== '' ? Number(now) : undefined)
  const changedYesNo = (now, before) => (now !== String(before ?? '') ? now === 'true' : undefined)
  const put = (key, value) => (value === undefined ? {} : { [key]: value })

  const body = {
    ...put('name', changedText(name, head?.name)),
    ...put('description', changedText(description, head?.description)),
    ...put('category', changedText(category, head?.category)),
    ...put('frequency', changedText(frequency, head?.frequency)),
    ...put('defaultAmount', changedNumber(defaultAmount, head?.defaultAmount)),
    ...put('currencyCode', changedText(currencyCode, head?.currencyCode)),
    ...put('taxable', changedYesNo(taxable, head?.taxable)),
    ...put('taxRatePercent', changedNumber(taxRatePercent, head?.taxRatePercent)),
    ...put('refundable', changedYesNo(refundable, head?.refundable)),
    ...put('concessionAllowed', changedYesNo(concessionAllowed, head?.concessionAllowed)),
    ...put('maximumConcessionPerYear', changedNumber(maximumConcessionPerYear, head?.maximumConcessionPerYear)),
    ...put('lateFeeApplicable', changedYesNo(lateFeeApplicable, head?.lateFeeApplicable)),
    ...put('sortOrder', changedNumber(sortOrder, head?.sortOrder)),
    ...put('active', changedYesNo(active, head?.active)),
    version: version.trim() === '' ? undefined : Number(version),
  }

  const send = async () => {
    setSending(true)
    const answer = await call('update-fee-head', { label: 'Edit a fee head', pathParams: { feeHeadDocsId: id ?? '' }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onSaved(answer.bodyJson)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit the fee head"
      description={`Code ${head?.headCode ?? ""}: the code never changes; switch the head off and add a new one instead. Every box shows what the head has now, and only a box you change is sent. Clear the description box to remove it.`}
      endpoint={<EndpointTag id="update-fee-head" name="Save" look="primary" pathParams={{ feeHeadDocsId: id }} />}
      previewLabel={result ? 'THE ANSWER' : 'WHAT WILL BE SENT'}
      preview={result ? <ModalAnswer result={result} /> : body}
      footer={result?.ok
        ? <Button look="primary" onClick={onClose}>Done</Button>
        : <Button look="primary" onClick={send} busy={sending}>Save</Button>}
    >
      <div className="field-grid">
        <Field label="Name" hint="Blank is 400 FEE_HEAD_NAME_REQUIRED.">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Category" hint="Sent only when changed.">
          <Select label="edit-category" value={category} options={CATEGORIES} onChange={setCategory} />
        </Field>
        <Field label="How often" hint="Sent only when changed.">
          <Select label="edit-frequency" value={frequency} options={FREQUENCIES} onChange={setFrequency} />
        </Field>
        <Field label="Starting amount" hint="0 or more, two places. There is no clearing; send 0.">
          <Input value={defaultAmount} onChange={(e) => setDefaultAmount(e.target.value)} />
        </Field>
        <Field label="Currency" hint="Sent only when changed.">
          <Input value={currencyCode} placeholder="INR" onChange={(e) => setCurrencyCode(e.target.value)} />
        </Field>
        <Field label="Taxable" hint="True with no rate anywhere is 400 TAX_RATE_REQUIRED. False drops the rate.">
          <Select label="edit-taxable" value={taxable} options={YES_NO} onChange={setTaxable} />
        </Field>
        <Field label="Tax rate %" hint="0 to 100, two places.">
          <Input value={taxRatePercent} onChange={(e) => setTaxRatePercent(e.target.value)} />
        </Field>
        <Field label="Refundable">
          <Select label="edit-refundable" value={refundable} options={YES_NO} onChange={setRefundable} />
        </Field>
        <Field label="Discount allowed" hint="False drops the yearly limit.">
          <Select label="edit-concessionAllowed" value={concessionAllowed} options={YES_NO} onChange={setConcessionAllowed} />
        </Field>
        <Field label="Most discount a year" hint="0 or more, two places.">
          <Input value={maximumConcessionPerYear} onChange={(e) => setMaximumConcessionPerYear(e.target.value)} />
        </Field>
        <Field label="Late fee can be added">
          <Select label="edit-lateFeeApplicable" value={lateFeeApplicable} options={YES_NO} onChange={setLateFeeApplicable} />
        </Field>
        <Field label="Sort order" hint="0 or more.">
          <Input value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </Field>
        <Field label="Switched on" hint="False: no new fee structure may use it; old bills stay. True switches it back on.">
          <Select label="edit-active" value={active} options={YES_NO} onChange={setActive} />
        </Field>
        <Field label="Version" required hint="The head's current version. Type an old one to see 409 CONCURRENT_MODIFICATION.">
          <Input value={version} onChange={(e) => setVersion(e.target.value)} />
        </Field>
        <Field label="Description" hint="Clear it to remove the description." wide>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

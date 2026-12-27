import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Package, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { createPlan, resetCreate, selectPlanCreate } from '../redux/plans/plansSlice.js'

/**
 * The new-plan box, opened from the Plans page. POST /platform/plans/drafts (plans #1): a name,
 * what it costs and how often, and the two ceilings. The plan starts as a draft nobody can buy;
 * features and publishing come after. Escape, the backdrop and Cancel close it without saving.
 */
const cycles = [
  ['MONTHLY', 'Every month'],
  ['QUARTERLY', 'Every 3 months'],
  ['HALF_YEARLY', 'Every 6 months'],
  ['YEARLY', 'Every year'],
  ['CUSTOM', 'Custom period'],
]

const EMPTY = {
  name: '', planCode: '', billingCycle: 'YEARLY', listPrice: '', currencyCode: 'INR',
  maxStudents: '', maxUsers: '', description: '', effectiveFrom: '', effectiveUntil: '',
}

/** "Premium Plus" -> "PREMIUM_PLUS", the same rule the backend uses when no code is sent. */
function suggestCode(name) {
  return name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40)
}

export default function NewPlanDialog({ onClose, onCreated }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, created } = useSelector(selectPlanCreate)
  const [form, setForm] = useState(EMPTY)
  const [codeEdited, setCodeEdited] = useState(false)

  // A fresh box every time: no old refusal or "created" from the last one.
  useEffect(() => { dispatch(resetCreate()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')
  const ready = form.name.trim() && form.listPrice !== '' && form.currencyCode.trim().length === 3
    && form.maxStudents !== '' && form.maxUsers !== ''

  function submit(e) {
    e.preventDefault()
    dispatch(createPlan({
      name: form.name.trim(),
      planCode: form.planCode.trim() || undefined,
      billingCycle: form.billingCycle,
      listPrice: Number(form.listPrice),
      currencyCode: form.currencyCode.trim().toUpperCase(),
      maxStudents: Number(form.maxStudents),
      maxUsers: Number(form.maxUsers),
      description: form.description.trim() || undefined,
      effectiveFrom: form.effectiveFrom ? `${form.effectiveFrom}T00:00:00Z` : undefined,
      effectiveUntil: form.effectiveUntil ? `${form.effectiveUntil}T23:59:59Z` : undefined,
    }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="new-plan-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><Package size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="new-plan-title" className="text-lg font-semibold">New plan</h2>
            <p className="text-sm text-gray-600">It starts as a draft nobody can buy. Add its features and publish it afterwards.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        {created ? (
          <div className="mt-5 flex flex-col gap-4">
            <p className="rounded-xl bg-green-50 px-3.5 py-2.5 text-sm text-green-700">
              <span className="font-medium">{created.name}</span> saved as a draft, code {created.planCode}. {created.nextStep}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Done</button>
              <button type="button" onClick={() => onCreated(created)} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700">Open the plan</button>
            </div>
          </div>
        ) : (
          <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
            {/* Wide and short: three fields to a row, so the whole plan is in view at once. */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Field label="Plan name" error={fieldErrors.name}>
                  <input className={`${inputClass} ${invalid('name')}`} value={form.name} autoFocus placeholder="Premium"
                    onChange={(e) => setForm({ ...form, name: e.target.value, planCode: codeEdited ? form.planCode : suggestCode(e.target.value) })} />
                </Field>
              </div>
              <Field label="Plan code" hint="Made from the name. Cannot change later." error={fieldErrors.planCode}>
                <input className={`${inputClass} ${invalid('planCode')} font-mono`} value={form.planCode}
                  onChange={(e) => { setCodeEdited(true); setForm({ ...form, planCode: e.target.value.toUpperCase() }) }} />
              </Field>

              <Field label="Price" hint="Per period. 0 is allowed." error={fieldErrors.listPrice}>
                <input className={`${inputClass} ${invalid('listPrice')}`} value={form.listPrice} onChange={set('listPrice')} type="number" min="0" step="0.01" inputMode="decimal" placeholder="49999" />
              </Field>
              <Field label="Currency" error={fieldErrors.currencyCode}>
                <input className={`${inputClass} ${invalid('currencyCode')} uppercase`} value={form.currencyCode} maxLength={3} onChange={(e) => setForm({ ...form, currencyCode: e.target.value.toUpperCase() })} />
              </Field>
              <Field label="Billed" error={fieldErrors.billingCycle}>
                <select className={`${inputClass} ${invalid('billingCycle')}`} value={form.billingCycle} onChange={set('billingCycle')}>
                  {cycles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>

              <Field label="Most students" error={fieldErrors.maxStudents}>
                <input className={`${inputClass} ${invalid('maxStudents')}`} value={form.maxStudents} onChange={set('maxStudents')} type="number" min="1" inputMode="numeric" placeholder="2000" />
              </Field>
              <Field label="Most staff accounts" error={fieldErrors.maxUsers}>
                <input className={`${inputClass} ${invalid('maxUsers')}`} value={form.maxUsers} onChange={set('maxUsers')} type="number" min="1" inputMode="numeric" placeholder="250" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="On sale from" hint="Optional" error={fieldErrors.effectiveFrom}>
                  <input className={`${inputClass} ${invalid('effectiveFrom')}`} value={form.effectiveFrom} onChange={set('effectiveFrom')} type="date" />
                </Field>
                <Field label="Until" hint="Optional" error={fieldErrors.effectiveUntil}>
                  <input className={`${inputClass} ${invalid('effectiveUntil')}`} value={form.effectiveUntil} onChange={set('effectiveUntil')} type="date" min={form.effectiveFrom || undefined} />
                </Field>
              </div>

              <div className="sm:col-span-3">
                <Field label="Description" hint="Optional. What a school reads about this plan." error={fieldErrors.description}>
                  <textarea className={`${inputClass} ${invalid('description')} min-h-16 resize-y`} value={form.description} onChange={set('description')} maxLength={500} rows={2} />
                </Field>
              </div>
            </div>

            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={busy || !ready} className={`${submitClass} w-auto`}>{busy ? 'Saving…' : 'Save draft'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Pencil, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { resetAct, selectPlanAct, updateDraft } from '../redux/plans/plansSlice.js'

/**
 * Fix a draft's details (plans #2): name, price, cycle, ceilings, description and selling window.
 * Only the fields that changed are sent, because the backend refuses an empty edit. Refused once
 * the plan is published, which is why the page never offers this on an active plan.
 */
const cycles = [
  ['MONTHLY', 'Every month'],
  ['QUARTERLY', 'Every 3 months'],
  ['HALF_YEARLY', 'Every 6 months'],
  ['YEARLY', 'Every year'],
  ['CUSTOM', 'Custom period'],
]

const day = (iso) => (iso ? iso.slice(0, 10) : '')

function fromPlan(plan) {
  return {
    name: plan.name ?? '',
    description: plan.description ?? '',
    billingCycle: plan.billingCycle ?? 'YEARLY',
    listPrice: plan.listPrice == null ? '' : String(plan.listPrice),
    currencyCode: plan.currencyCode ?? 'INR',
    maxStudents: plan.maxStudents == null ? '' : String(plan.maxStudents),
    maxUsers: plan.maxUsers == null ? '' : String(plan.maxUsers),
    effectiveFrom: day(plan.effectiveFrom),
    effectiveUntil: day(plan.effectiveUntil),
  }
}

export default function EditPlanDialog({ plan, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectPlanAct)
  const [form, setForm] = useState(() => fromPlan(plan))
  const start = fromPlan(plan)

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')
  const changed = (key) => form[key] !== start[key]
  const anyChange = Object.keys(form).some(changed)

  function submit(e) {
    e.preventDefault()
    const body = {}
    if (changed('name')) body.name = form.name.trim()
    if (changed('description')) body.description = form.description.trim()
    if (changed('billingCycle')) body.billingCycle = form.billingCycle
    if (changed('listPrice')) body.listPrice = Number(form.listPrice)
    if (changed('currencyCode')) body.currencyCode = form.currencyCode.trim().toUpperCase()
    if (changed('maxStudents')) body.maxStudents = Number(form.maxStudents)
    if (changed('maxUsers')) body.maxUsers = Number(form.maxUsers)
    if (changed('effectiveFrom') || changed('effectiveUntil')) {
      body.sellingWindow = {
        effectiveFrom: form.effectiveFrom ? `${form.effectiveFrom}T00:00:00Z` : null,
        effectiveUntil: form.effectiveUntil ? `${form.effectiveUntil}T23:59:59Z` : null,
      }
    }
    dispatch(updateDraft({ code: plan.planCode, version: plan.planVersion, body }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="edit-plan-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><Pencil size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="edit-plan-title" className="text-lg font-semibold">Edit draft</h2>
            <p className="text-sm text-gray-600">{plan.planCode} · version {plan.planVersion}. Still a draft, so everything here can change.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Plan name" error={fieldErrors.name}>
                <input className={`${inputClass} ${invalid('name')}`} value={form.name} onChange={set('name')} autoFocus />
              </Field>
            </div>
            <Field label="Plan code" hint="Fixed for every version.">
              <input className={`${inputClass} font-mono bg-gray-50 text-gray-500`} value={plan.planCode} readOnly />
            </Field>

            <Field label="Price" hint="Per period. 0 is allowed." error={fieldErrors.listPrice}>
              <input className={`${inputClass} ${invalid('listPrice')}`} value={form.listPrice} onChange={set('listPrice')} type="number" min="0" step="0.01" inputMode="decimal" />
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
              <input className={`${inputClass} ${invalid('maxStudents')}`} value={form.maxStudents} onChange={set('maxStudents')} type="number" min="1" inputMode="numeric" />
            </Field>
            <Field label="Most staff accounts" error={fieldErrors.maxUsers}>
              <input className={`${inputClass} ${invalid('maxUsers')}`} value={form.maxUsers} onChange={set('maxUsers')} type="number" min="1" inputMode="numeric" />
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
              <Field label="Description" hint="Optional. Clear it to remove the description." error={fieldErrors.description}>
                <textarea className={`${inputClass} ${invalid('description')} min-h-16 resize-y`} value={form.description} onChange={set('description')} maxLength={500} rows={2} />
              </Field>
            </div>
          </div>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || !anyChange} className={`${submitClass} w-auto`}>{busy ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

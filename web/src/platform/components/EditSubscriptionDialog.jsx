import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Pencil, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { resetAct, selectSubscriptionAct, updateSubscription } from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Edit the terms of a school's subscription (plans #14): status, billing cycle and dates, auto
 * renewal, and the two limits. Only what changed is sent, plus a reason, which the backend keeps
 * on the subscription and in its history. Nothing about the money is here: the price, currency
 * and plan each have their own endpoint.
 *
 * The cadence decides the dates it needs: a new billing cycle must come with a period start, and
 * CUSTOM must also say when the period ends; the other four work the end out themselves.
 */
const statuses = [
  ['TRIAL', 'On trial'], ['ACTIVE', 'Active'], ['PAST_DUE', 'Payment overdue'],
  ['SUSPENDED', 'Suspended'], ['CANCELLED', 'Cancelled'], ['EXPIRED', 'Expired'],
]
const cycles = [
  ['MONTHLY', 'Monthly'], ['QUARTERLY', 'Quarterly'], ['HALF_YEARLY', 'Every six months'],
  ['YEARLY', 'Yearly'], ['CUSTOM', 'Custom period'],
]
const day = (iso) => (iso ? iso.slice(0, 10) : '')

export default function EditSubscriptionDialog({ schoolId, subscription: sub, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectSubscriptionAct)
  const initial = {
    status: sub.status ?? '',
    billingCycle: sub.billingCycle ?? '',
    currentPeriodStart: day(sub.currentPeriodStart),
    currentPeriodEnd: day(sub.currentPeriodEnd),
    autoRenew: sub.autoRenew == null ? '' : String(sub.autoRenew),
    maxStudentsOverride: sub.maxStudentsOverride == null ? '' : String(sub.maxStudentsOverride),
    maxUsersOverride: sub.maxUsersOverride == null ? '' : String(sub.maxUsersOverride),
    reason: '',
  }
  const [form, setForm] = useState(initial)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const changed = (key) => form[key] !== initial[key]
  const cycleChanged = changed('billingCycle')
  const customAfter = form.billingCycle === 'CUSTOM'
  const nothingChanged = !['status', 'billingCycle', 'currentPeriodStart', 'currentPeriodEnd', 'autoRenew', 'maxStudentsOverride', 'maxUsersOverride'].some(changed)

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  function submit(e) {
    e.preventDefault()
    const body = { reason: form.reason.trim() }
    if (changed('status')) body.status = form.status
    if (cycleChanged) body.billingCycle = form.billingCycle
    // A new cycle always restates the start; otherwise only a moved start is sent.
    if ((cycleChanged || changed('currentPeriodStart')) && form.currentPeriodStart) body.currentPeriodStart = `${form.currentPeriodStart}T00:00:00Z`
    // Only a custom period takes an end date; the other cycles work it out from the start.
    if (customAfter && changed('currentPeriodEnd') && form.currentPeriodEnd) body.currentPeriodEnd = `${form.currentPeriodEnd}T23:59:59Z`
    if (cycleChanged && customAfter && !body.currentPeriodEnd && form.currentPeriodEnd) body.currentPeriodEnd = `${form.currentPeriodEnd}T23:59:59Z`
    if (changed('autoRenew') && form.autoRenew !== '') body.autoRenew = form.autoRenew === 'true'
    // Zero removes a limit and falls back to the plan's own; empty leaves it alone.
    if (changed('maxStudentsOverride') && form.maxStudentsOverride !== '') body.maxStudentsOverride = Number(form.maxStudentsOverride)
    if (changed('maxUsersOverride') && form.maxUsersOverride !== '') body.maxUsersOverride = Number(form.maxUsersOverride)
    dispatch(updateSubscription({ schoolId, body }))
  }

  const invalid = (key) => (fieldErrors[key] ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : '')

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="edit-subscription-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><Pencil size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="edit-subscription-title" className="text-lg font-semibold">Edit the terms</h2>
            <p className="text-sm text-gray-600">{sub.subscriptionNo}. Status, dates, billing cycle, limits and auto renewal. Only what you change is sent. The price and the plan are changed elsewhere.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Status" hint="An override: no rules apply, and it cannot be edited again once it leaves trial or active." error={fieldErrors.status}>
              <select className={`${inputClass} ${invalid('status')}`} value={form.status} onChange={set('status')}>
                {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </Field>
            <Field label="Auto renew" error={fieldErrors.autoRenew}>
              <select className={inputClass} value={form.autoRenew} onChange={set('autoRenew')}>
                <option value="">Leave as it is</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </Field>
            <Field label="Billed" hint={cycleChanged ? 'A new cycle needs the period start below.' : 'Changing it moves the period end.'} error={fieldErrors.billingCycle}>
              <select className={`${inputClass} ${invalid('billingCycle')}`} value={form.billingCycle} onChange={set('billingCycle')}>
                {cycles.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Period starts" hint={cycleChanged ? 'Required with a new cycle. Today or later.' : 'Moving it moves the end with it. Today or later.'} error={fieldErrors.currentPeriodStart}>
              <input className={`${inputClass} ${invalid('currentPeriodStart')}`} value={form.currentPeriodStart} onChange={set('currentPeriodStart')} type="date" />
            </Field>
            <Field label="Period ends" hint={customAfter ? 'A custom period says when it ends.' : 'Worked out from the start and the cycle.'} error={fieldErrors.currentPeriodEnd}>
              <input className={`${inputClass} ${invalid('currentPeriodEnd')} disabled:bg-gray-50 disabled:text-gray-400`} value={form.currentPeriodEnd} onChange={set('currentPeriodEnd')} type="date" disabled={!customAfter} min={form.currentPeriodStart || undefined} />
            </Field>
            <div className="grid gap-4 grid-cols-2">
              <Field label="Most students" hint="0 removes the limit." error={fieldErrors.maxStudentsOverride}>
                <input className={`${inputClass} ${invalid('maxStudentsOverride')}`} value={form.maxStudentsOverride} onChange={set('maxStudentsOverride')} type="number" min="0" placeholder={sub.maxStudents == null ? 'Plan: unlimited' : `Plan: ${sub.maxStudents}`} />
              </Field>
              <Field label="Most staff" hint="0 removes the limit." error={fieldErrors.maxUsersOverride}>
                <input className={`${inputClass} ${invalid('maxUsersOverride')}`} value={form.maxUsersOverride} onChange={set('maxUsersOverride')} type="number" min="0" placeholder={sub.maxUsers == null ? 'Plan: unlimited' : `Plan: ${sub.maxUsers}`} />
              </Field>
            </div>
          </div>

          <Field label="Reason" hint="Kept on the subscription and in its history, so the change can be explained later." error={fieldErrors.reason}>
            <textarea className={`${inputClass} ${invalid('reason')} min-h-20`} value={form.reason} onChange={set('reason')} maxLength={500} placeholder="Why the terms are changing" />
          </Field>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex items-center justify-end gap-2">
            {nothingChanged && <span className="mr-auto text-xs text-gray-400">Nothing changed yet.</span>}
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || nothingChanged || !form.reason.trim()} className={`${submitClass} w-auto`}>{busy ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { ArrowLeftRight, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { price } from '../lib/format.js'
import { loadPlanMenu, selectPlanMenu, selectPlanMenuState } from '../redux/plans/plansSlice.js'
import { changePlan, resetAct, selectSubscriptionAct } from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Move a school onto another plan (plans #16). The row it is on is closed at the handover and a
 * new row opens on the new plan's terms, always active: this is also how a trial starts paying
 * and how a cancelled or expired school comes back.
 *
 * The plan changes at once. The period start says when the new billing period begins, today or
 * later. Everything else is optional and absent means the new plan's own: its cadence, its list
 * price, its limits. Auto renew is the one exception: absent leaves the school's standing
 * instruction as it is. A discount or a negotiated limit on the old plan is not carried over
 * unless it is restated here.
 *
 * The menu of plans on sale is the catalogue (#8) asked once and kept; it is not asked again
 * while the kept answer is fresh.
 */
const cycles = [
  ['MONTHLY', 'Monthly'], ['QUARTERLY', 'Quarterly'], ['HALF_YEARLY', 'Every six months'],
  ['YEARLY', 'Yearly'], ['CUSTOM', 'Custom period'],
]
const cycleLabel = Object.fromEntries(cycles)
const today = () => new Date().toISOString().slice(0, 10)

export default function ChangePlanDialog({ schoolId, subscription: sub, onClose, onDone }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectSubscriptionAct)
  const menu = useSelector(selectPlanMenu)
  const menuState = useSelector(selectPlanMenuState)
  const [form, setForm] = useState({
    planCode: '', currentPeriodStart: today(), billingCycle: '', currentPeriodEnd: '',
    contractedPrice: '', maxStudentsOverride: '', maxUsersOverride: '', autoRenew: '', reason: '',
  })
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // Only plans that can be sold today, and never the one the school is already on.
  const choices = (menu ?? []).filter((p) => p.sellable && p.planCode !== sub.planCode)
  const target = choices.find((p) => p.planCode === form.planCode) ?? null
  // The cadence that decides the period: the one chosen here, else the new plan's own.
  const cycleAfter = form.billingCycle || target?.billingCycle || ''
  const custom = cycleAfter === 'CUSTOM'

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => { dispatch(loadPlanMenu()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onDone() }, [done, onDone])

  function submit(e) {
    e.preventDefault()
    const body = { planCode: form.planCode, reason: form.reason.trim(), currentPeriodStart: `${form.currentPeriodStart}T00:00:00Z` }
    if (form.billingCycle) body.billingCycle = form.billingCycle
    if (custom && form.currentPeriodEnd) body.currentPeriodEnd = `${form.currentPeriodEnd}T23:59:59Z`
    if (form.contractedPrice !== '') body.contractedPrice = Number(form.contractedPrice)
    if (form.maxStudentsOverride !== '') body.maxStudentsOverride = Number(form.maxStudentsOverride)
    if (form.maxUsersOverride !== '') body.maxUsersOverride = Number(form.maxUsersOverride)
    if (form.autoRenew !== '') body.autoRenew = form.autoRenew === 'true'
    dispatch(changePlan({ schoolId, body }))
  }

  const invalid = (key) => (fieldErrors[key] ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : '')
  const limit = (n) => (n == null ? 'unlimited' : String(n))
  const ready = form.planCode && form.currentPeriodStart && form.reason.trim() && (!custom || form.currentPeriodEnd)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="change-plan-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><ArrowLeftRight size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="change-plan-title" className="text-lg font-semibold">Change the plan</h2>
            <p className="text-sm text-gray-600">{sub.subscriptionNo} on {sub.planName} is closed at the handover and a new subscription opens on the new plan, active from the start. The plan changes now; the date says when the new billing period begins. Nothing is invoiced, credited or refunded yet.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="New plan" hint={target ? `${price(target.listPrice, target.currencyCode)} per ${cycleLabel[target.billingCycle]?.toLowerCase() ?? target.billingCycle}, up to ${limit(target.maxStudents)} students and ${limit(target.maxUsers)} staff.` : menuState.status === 'failed' ? menuState.error : 'Only plans on sale today are listed.'} error={fieldErrors.planCode}>
                <select className={`${inputClass} ${invalid('planCode')}`} value={form.planCode} onChange={set('planCode')} disabled={menuState.status === 'loading' && !menu}>
                  <option value="">{menuState.status === 'loading' && !menu ? 'Loading plans…' : choices.length ? 'Choose a plan' : 'No other plan is on sale'}</option>
                  {choices.map((p) => <option key={p.planCode} value={p.planCode}>{p.name} ({p.planCode}){p.publiclyAvailable === false ? ' · private' : ''}</option>)}
                </select>
              </Field>
            </div>
            <Field label="New period starts" hint="Today or later. The old subscription ends at this same moment." error={fieldErrors.currentPeriodStart}>
              <input className={`${inputClass} ${invalid('currentPeriodStart')}`} value={form.currentPeriodStart} onChange={set('currentPeriodStart')} type="date" min={today()} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Billed" hint="Leave as the plan's own unless something else was agreed." error={fieldErrors.billingCycle}>
              <select className={`${inputClass} ${invalid('billingCycle')}`} value={form.billingCycle} onChange={set('billingCycle')}>
                <option value="">{target ? `The plan's own (${cycleLabel[target.billingCycle] ?? target.billingCycle})` : "The plan's own"}</option>
                {cycles.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </Field>
            <Field label="Period ends" hint={custom ? 'A custom period says when it ends.' : 'Worked out from the start and the cycle.'} error={fieldErrors.currentPeriodEnd}>
              <input className={`${inputClass} ${invalid('currentPeriodEnd')} disabled:bg-gray-50 disabled:text-gray-400`} value={form.currentPeriodEnd} onChange={set('currentPeriodEnd')} type="date" disabled={!custom} min={form.currentPeriodStart || undefined} />
            </Field>
            <Field label="Agreed price" hint={target ? `Leave blank for the list price, ${price(target.listPrice, target.currencyCode)}.` : 'Leave blank for the list price.'} error={fieldErrors.contractedPrice}>
              <input className={`${inputClass} ${invalid('contractedPrice')}`} value={form.contractedPrice} onChange={set('contractedPrice')} type="number" min="0" step="0.01" placeholder={target ? String(target.listPrice) : ''} />
            </Field>
            <Field label="Auto renew" hint="Blank keeps the school's current setting." error={fieldErrors.autoRenew}>
              <select className={inputClass} value={form.autoRenew} onChange={set('autoRenew')}>
                <option value="">Keep as it is ({sub.autoRenew ? 'yes' : 'no'})</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Most students" hint="Blank takes the plan's own. A limit agreed on the old plan is not carried over." error={fieldErrors.maxStudentsOverride}>
              <input className={`${inputClass} ${invalid('maxStudentsOverride')}`} value={form.maxStudentsOverride} onChange={set('maxStudentsOverride')} type="number" min="1" placeholder={target ? `Plan: ${limit(target.maxStudents)}` : ''} />
            </Field>
            <Field label="Most staff" hint="Blank takes the plan's own." error={fieldErrors.maxUsersOverride}>
              <input className={`${inputClass} ${invalid('maxUsersOverride')}`} value={form.maxUsersOverride} onChange={set('maxUsersOverride')} type="number" min="1" placeholder={target ? `Plan: ${limit(target.maxUsers)}` : ''} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Reason" hint="Kept on the new subscription and in its history." error={fieldErrors.reason}>
                <textarea className={`${inputClass} ${invalid('reason')} min-h-20`} value={form.reason} onChange={set('reason')} maxLength={500} placeholder="Why the school is moving plan" />
              </Field>
            </div>
          </div>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || !ready} className={`${submitClass} w-auto`}>{busy ? 'Changing…' : 'Change the plan'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

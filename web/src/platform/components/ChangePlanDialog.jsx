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
 * The menu is the catalogue (#8) asked once and kept; it is not asked again while the kept
 * answer is fresh. Every plan is listed: a draft or a retired plan is greyed out with the reason,
 * and the plan the school is already on is left out. A plan on sale but not on the public list
 * is a private quote and may be chosen.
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

  // Every plan but the one the school is already on; only one on sale can be chosen.
  const choices = (menu ?? []).filter((p) => p.planCode !== sub.planCode)
  const why = (p) => (p.status === 'DRAFT' ? 'draft, not on sale yet' : p.status === 'RETIRED' ? 'retired' : p.publiclyAvailable === false ? 'private' : '')
  const target = choices.find((p) => p.planCode === form.planCode) ?? null
  // The cadence that decides the period: the one chosen here, else the new plan's own.
  const cycleAfter = form.billingCycle || target?.billingCycle || ''
  const custom = cycleAfter === 'CUSTOM'
  const menuLoading = menuState.status === 'loading' && !menu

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

  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')
  const limit = (n) => (n == null ? 'no limit' : String(n))
  const ready = form.planCode && form.currentPeriodStart && form.reason.trim() && (!custom || form.currentPeriodEnd)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="change-plan-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><ArrowLeftRight size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="change-plan-title" className="text-lg font-semibold">Change the plan</h2>
            <p className="text-sm text-gray-600">{sub.subscriptionNo} closes and a new subscription opens on the new plan, active from the start. Nothing is invoiced or refunded yet.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="New plan" hint={target ? `${price(target.listPrice, target.currencyCode)} ${cycleLabel[target.billingCycle]?.toLowerCase() ?? ''}, ${limit(target.maxStudents)} students, ${limit(target.maxUsers)} staff` : menuState.status === 'failed' ? menuState.error : 'A draft or retired plan cannot be chosen'} error={fieldErrors.planCode}>
                <select className={`${inputClass} ${invalid('planCode')}`} value={form.planCode} onChange={set('planCode')} disabled={menuLoading} autoFocus>
                  <option value="">{menuLoading ? 'Loading…' : choices.length ? 'Choose a plan' : 'There is no other plan'}</option>
                  {choices.map((p) => <option key={p.planCode} value={p.planCode} disabled={p.status !== 'ACTIVE'}>{p.name} ({p.planCode}){why(p) ? ` · ${why(p)}` : ''}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Billed" hint="Blank: the plan's own" error={fieldErrors.billingCycle}>
              <select className={`${inputClass} ${invalid('billingCycle')}`} value={form.billingCycle} onChange={set('billingCycle')}>
                <option value="">{target ? `As the plan: ${cycleLabel[target.billingCycle] ?? target.billingCycle}` : 'As the plan'}</option>
                {cycles.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </Field>
            <Field label="New period starts" hint="Today or later" error={fieldErrors.currentPeriodStart}>
              <input className={`${inputClass} ${invalid('currentPeriodStart')}`} value={form.currentPeriodStart} onChange={set('currentPeriodStart')} type="date" min={today()} />
            </Field>
            <Field label="Period ends" hint={custom ? 'Needed for a custom period' : 'Set by the cycle'} error={fieldErrors.currentPeriodEnd}>
              <input className={`${inputClass} ${invalid('currentPeriodEnd')} disabled:bg-gray-50 disabled:text-gray-400`} value={form.currentPeriodEnd} onChange={set('currentPeriodEnd')} type="date" disabled={!custom} min={form.currentPeriodStart || undefined} />
            </Field>
            <Field label="Agreed price" hint={target ? `Blank: list price ${price(target.listPrice, target.currencyCode)}` : 'Blank: the list price'} error={fieldErrors.contractedPrice}>
              <input className={`${inputClass} ${invalid('contractedPrice')}`} value={form.contractedPrice} onChange={set('contractedPrice')} type="number" min="0" step="0.01" inputMode="decimal" placeholder={target ? String(target.listPrice) : ''} />
            </Field>

            <Field label="Most students" hint="Blank: the plan's own" error={fieldErrors.maxStudentsOverride}>
              <input className={`${inputClass} ${invalid('maxStudentsOverride')}`} value={form.maxStudentsOverride} onChange={set('maxStudentsOverride')} type="number" min="1" inputMode="numeric" placeholder={target ? limit(target.maxStudents) : ''} />
            </Field>
            <Field label="Most staff accounts" hint="Blank: the plan's own" error={fieldErrors.maxUsersOverride}>
              <input className={`${inputClass} ${invalid('maxUsersOverride')}`} value={form.maxUsersOverride} onChange={set('maxUsersOverride')} type="number" min="1" inputMode="numeric" placeholder={target ? limit(target.maxUsers) : ''} />
            </Field>
            <Field label="Auto renew" hint="Blank: as it is now" error={fieldErrors.autoRenew}>
              <select className={inputClass} value={form.autoRenew} onChange={set('autoRenew')}>
                <option value="">Keep ({sub.autoRenew ? 'yes' : 'no'})</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </Field>

            <div className="sm:col-span-3">
              <Field label="Reason" hint="Kept with the subscription and its history" error={fieldErrors.reason}>
                <textarea className={`${inputClass} ${invalid('reason')} min-h-16 resize-y`} value={form.reason} onChange={set('reason')} maxLength={500} rows={2} />
              </Field>
            </div>
          </div>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || !ready} className={submitClass}>{busy ? 'Changing…' : 'Change the plan'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

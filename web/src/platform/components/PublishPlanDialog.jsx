import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Rocket, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { publishPlan, resetAct, selectPlanAct } from '../redux/plans/plansSlice.js'

/**
 * Publish a draft (plans #4). A one-way door: after this the version can never be edited, so
 * the box says so and asks for the selling window on purpose rather than defaulting it quietly.
 * No dates means on sale now, for ever. The backend refuses a plan with no features.
 */
const day = (iso) => (iso ? iso.slice(0, 10) : '')

export default function PublishPlanDialog({ plan, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectPlanAct)
  const [from, setFrom] = useState(day(plan.effectiveFrom))
  const [until, setUntil] = useState(day(plan.effectiveUntil))
  const noFeatures = (plan.featureCount ?? plan.features?.length ?? 0) === 0

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  function submit(e) {
    e.preventDefault()
    const body = {}
    if (from) body.effectiveFrom = `${from}T00:00:00Z`
    if (until) body.effectiveUntil = `${until}T23:59:59Z`
    dispatch(publishPlan({ code: plan.planCode, body: Object.keys(body).length ? body : null }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/40 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="publish-plan-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700"><Rocket size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="publish-plan-title" className="text-lg font-semibold">Publish {plan.name}?</h2>
            <p className="text-sm text-gray-600">{plan.planCode} becomes a real plan schools can be sold. <span className="font-medium text-gray-900">This cannot be undone, and the plan can never be edited again.</span> A new price later means a new plan with a new code; the name can stay the same.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          {noFeatures && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">This plan has no features yet, so it cannot be published. Set its features first.</p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="On sale from" hint="Empty means now." error={fieldErrors.effectiveFrom}>
              <input className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} type="date" />
            </Field>
            <Field label="Until" hint="Empty means until it is retired." error={fieldErrors.effectiveUntil}>
              <input className={inputClass} value={until} onChange={(e) => setUntil(e.target.value)} type="date" min={from || undefined} />
            </Field>
          </div>
          <p className="text-xs text-gray-400">Publishing does not put it on the public list. That is a separate switch, so it can be offered privately first.</p>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || noFeatures} className={`${submitClass} w-auto`}>{busy ? 'Publishing…' : 'Publish'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

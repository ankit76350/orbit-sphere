import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { ListChecks, X } from 'lucide-react'
import { inputClass, submitClass } from './form.jsx'
import { featureCatalogue, metricWord, overagePolicies } from '../lib/planFeatures.js'
import { resetAct, selectPlanAct, setFeatures } from '../redux/plans/plansSlice.js'

/**
 * Set the whole feature list of a draft (plans #3). Every feature the platform has is listed;
 * tick the ones this plan includes. A ticked feature that counts something can carry a usage
 * limit, and a limit needs to say what happens when a school reaches it. The list sent replaces
 * the old one in full, which is how the backend wants it.
 */
function fromPlan(plan) {
  const chosen = {}
  for (const f of plan.features ?? []) {
    chosen[f.featureCode] = {
      enabled: f.enabled !== false,
      usageLimit: f.usageLimit == null ? '' : String(f.usageLimit),
      overagePolicy: f.overagePolicy ?? 'BLOCK',
    }
  }
  return chosen
}

export default function PlanFeaturesDialog({ plan, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, done } = useSelector(selectPlanAct)
  const [chosen, setChosen] = useState(() => fromPlan(plan))

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  const toggle = (code) => {
    const next = { ...chosen }
    if (next[code]) delete next[code]
    else next[code] = { enabled: true, usageLimit: '', overagePolicy: 'BLOCK' }
    setChosen(next)
  }
  const setOne = (code, patch) => setChosen({ ...chosen, [code]: { ...chosen[code], ...patch } })
  const count = Object.keys(chosen).length

  function submit(e) {
    e.preventDefault()
    const features = featureCatalogue
      .filter(([code]) => chosen[code])
      .map(([code, , , metric]) => {
        const one = chosen[code]
        const limit = metric && one.usageLimit !== '' ? Number(one.usageLimit) : null
        return {
          featureCode: code,
          enabled: one.enabled,
          usageLimit: limit,
          overagePolicy: limit == null ? null : one.overagePolicy,
        }
      })
    dispatch(setFeatures({ code: plan.planCode, version: plan.planVersion, features }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="plan-features-title" onClick={(e) => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-gray-200 bg-white shadow-xl">
        <div className="flex items-start gap-3 p-6 pb-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><ListChecks size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="plan-features-title" className="text-lg font-semibold">What this plan includes</h2>
            <p className="text-sm text-gray-600">{plan.planCode} · version {plan.planVersion}. Tick a feature to include it. A plan with none cannot be published.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit} noValidate>
          <div className="min-h-0 flex-1 overflow-y-auto border-y border-gray-200">
            {featureCatalogue.map(([code, label, about, metric]) => {
              const one = chosen[code]
              const hasLimit = one && metric && one.usageLimit !== ''
              return (
                <div key={code} className={`grid items-center gap-x-4 gap-y-2 border-b border-gray-100 px-6 py-3 last:border-b-0 sm:grid-cols-[1.25rem_1fr_auto] ${one ? '' : 'text-gray-500'}`}>
                  <input type="checkbox" id={`f-${code}`} checked={Boolean(one)} onChange={() => toggle(code)} className="size-4 accent-orange-600" />
                  <label htmlFor={`f-${code}`} className="min-w-0 cursor-pointer">
                    <div className={`text-sm ${one ? 'font-medium text-gray-900' : ''}`}>{label}</div>
                    <div className="text-xs text-gray-400">{about}</div>
                  </label>
                  {one ? (
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                        <input type="checkbox" checked={one.enabled} onChange={(e) => setOne(code, { enabled: e.target.checked })} className="size-3.5 accent-orange-600" />
                        Switched on
                      </label>
                      {metric && (
                        <>
                          <input className={`${inputClass} w-28 px-2.5 py-1.5 text-xs`} type="number" min="1" inputMode="numeric" placeholder="No limit"
                            value={one.usageLimit} onChange={(e) => setOne(code, { usageLimit: e.target.value })} />
                          <span className="text-xs text-gray-400">{metricWord[metric] ?? metric.toLowerCase()}</span>
                          {hasLimit && (
                            <select className={`${inputClass} w-auto px-2.5 py-1.5 text-xs`} value={one.overagePolicy} onChange={(e) => setOne(code, { overagePolicy: e.target.value })}>
                              {overagePolicies.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                            </select>
                          )}
                        </>
                      )}
                    </div>
                  ) : <div className="hidden sm:block" />}
                </div>
              )
            })}
          </div>

          <div className="flex flex-col gap-3 p-6 pt-4">
            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-gray-600">{count} of {featureCatalogue.length} included</span>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={busy} className={`${submitClass} w-auto`}>{busy ? 'Saving…' : 'Save features'}</button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

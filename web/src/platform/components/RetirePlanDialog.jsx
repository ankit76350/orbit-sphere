import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Archive, X } from 'lucide-react'
import { submitClass } from './form.jsx'
import { retirePlan, resetAct, selectPlanAct } from '../redux/plans/plansSlice.js'

/**
 * Retire a plan (plans #6). A one-way door: nothing brings a retired plan back, so the box says
 * exactly what changes and what does not before asking. Schools already on it keep it; a draft
 * that was never sold is simply withdrawn. Either way the plan code stays taken.
 */
export default function RetirePlanDialog({ plan, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, done } = useSelector(selectPlanAct)
  const draft = plan.status === 'DRAFT'

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  function submit(e) {
    e.preventDefault()
    dispatch(retirePlan({ code: plan.planCode }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/40 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="retire-plan-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><Archive size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="retire-plan-title" className="text-lg font-semibold">{draft ? 'Withdraw' : 'Retire'} {plan.name}?</h2>
            <p className="text-sm text-gray-600">
              {draft
                ? <>{plan.planCode} is still a draft, so nobody has bought it. Withdrawing it takes it off the table for good. </>
                : <>{plan.planCode} stops being sold: no new school can pick it. Schools already on it keep it, at the price and features they were sold. </>}
              <span className="font-medium text-gray-900">This cannot be undone</span>, and the code {plan.planCode} stays taken.
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Keep it</button>
            <button type="submit" disabled={busy} className={`${submitClass} w-auto`}>{busy ? 'Retiring…' : (draft ? 'Withdraw' : 'Retire')}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

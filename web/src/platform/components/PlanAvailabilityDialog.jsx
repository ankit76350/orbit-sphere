import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Eye, EyeOff, X } from 'lucide-react'
import { submitClass } from './form.jsx'
import { setAvailability, resetAct, selectPlanAct } from '../redux/plans/plansSlice.js'

/**
 * Put a plan on the public list, or take it off (plans #7). A switch, not a door: it can be
 * flipped back any time. The box says what the switch does and does not do, because on its own
 * it sells nothing — the plan also has to be published and inside its selling window.
 */
export default function PlanAvailabilityDialog({ plan, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, done } = useSelector(selectPlanAct)
  const listing = !plan.publiclyAvailable
  const published = plan.status === 'ACTIVE'

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  function submit(e) {
    e.preventDefault()
    dispatch(setAvailability({ code: plan.planCode, publiclyAvailable: listing }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/40 px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="plan-availability-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600">{listing ? <Eye size={18} /> : <EyeOff size={18} />}</span>
          <div className="min-w-0 flex-1">
            <h2 id="plan-availability-title" className="text-lg font-semibold">{listing ? 'Put' : 'Take'} {plan.name} {listing ? 'on' : 'off'} the public list?</h2>
            <p className="text-sm text-gray-600">
              {listing
                ? <>Schools will see {plan.planCode} on the pricing page and can pick it themselves. {published ? 'It is published, so it goes on sale as soon as its selling window is open.' : 'It is not published yet, so nothing is for sale until it is.'}</>
                : <>{plan.planCode} leaves the pricing page. It can still be sold privately in a quote, and schools already on it are not affected.</>}
              {' '}This can be switched back at any time.
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy} className={`${submitClass} w-auto`}>{busy ? 'Saving…' : (listing ? 'Put it on the list' : 'Take it off')}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

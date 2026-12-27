import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { RotateCw, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { price, shortDate } from '../lib/format.js'
import { renewSubscription, resetAct, selectSubscriptionAct } from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Renew a subscription whose period has ended (plans #17). The row that ran its course is closed
 * and kept; a new row opens on the same plan, price, limits and cycle, active, starting the day
 * the last period ended so the periods meet. Nothing is sent for the four fixed cycles: the cycle
 * decides the length. A custom cycle has no length, so it is asked when the next period ends.
 * No invoice is raised.
 */
const cycleDays = { MONTHLY: 30, QUARTERLY: 90, HALF_YEARLY: 180, YEARLY: 365 }
const day = (iso) => (iso ? iso.slice(0, 10) : '')

export default function RenewSubscriptionDialog({ schoolId, subscription: sub, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectSubscriptionAct)
  const custom = sub.billingCycle === 'CUSTOM'
  const [end, setEnd] = useState('')
  const days = cycleDays[sub.billingCycle]

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  function submit(e) {
    e.preventDefault()
    dispatch(renewSubscription({ schoolId, body: custom ? { currentPeriodEnd: `${end}T23:59:59Z` } : {} }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="renew-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><RotateCw size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="renew-title" className="text-lg font-semibold">Renew the subscription</h2>
            <p className="text-sm text-gray-600">{sub.subscriptionNo} is closed and kept. A new subscription opens on the same terms, active.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <div className="grid gap-x-6 gap-y-3 rounded-xl bg-gray-50 px-4 py-3 text-sm sm:grid-cols-3">
            <div><div className="text-xs text-gray-500">Plan</div><div className="font-medium">{sub.planName}</div></div>
            <div><div className="text-xs text-gray-500">Price</div><div className="font-medium">{price(sub.contractedPrice, sub.currencyCode)}</div></div>
            <div><div className="text-xs text-gray-500">Next period starts</div><div className="font-medium">{shortDate(sub.currentPeriodEnd)}</div></div>
          </div>

          {custom
            ? (
              <Field label="Next period ends" hint="A custom period has no set length, so the end is asked for" error={fieldErrors.currentPeriodEnd}>
                <input className={`${inputClass} ${fieldErrors.currentPeriodEnd ? 'border-red-400' : ''}`} value={end} onChange={(e) => setEnd(e.target.value)} type="date" min={day(sub.currentPeriodEnd)} autoFocus />
              </Field>
            )
            : <p className="text-sm text-gray-600">The next period runs {days ? `${days} days` : 'one cycle'} from the day the last one ended, so the two meet. No invoice is raised and no money is taken.</p>}

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || (custom && !end)} className={submitClass}>{busy ? 'Renewing…' : 'Renew'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

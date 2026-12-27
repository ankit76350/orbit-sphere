import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Ban, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { shortDate } from '../lib/format.js'
import { cancelSubscription, resetAct, selectSubscriptionAct } from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Cancel a school's subscription (plans #21). The ordinary cancellation lets the school keep the
 * product until the period it paid for runs out; "stop access now" trims the period to this
 * moment instead. Nothing undoes a cancellation: it will not be renewed or resumed, and bringing
 * the school back means selling it a plan again. No money is refunded.
 *
 * A subscription already cancelled with its period still running can only be escalated to stop
 * now, so the switch is then on and locked.
 */
export default function CancelSubscriptionDialog({ schoolId, subscription: sub, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectSubscriptionAct)
  const escalating = sub.status === 'CANCELLED'
  const [reason, setReason] = useState('')
  const [immediate, setImmediate] = useState(escalating)

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onClose() }, [done, onClose])

  function submit(e) {
    e.preventDefault()
    const body = { reason: reason.trim() }
    if (immediate) body.immediate = true
    dispatch(cancelSubscription({ schoolId, body }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="cancel-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600"><Ban size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="cancel-title" className="text-lg font-semibold">{escalating ? 'Stop access now' : 'Cancel the subscription'}</h2>
            <p className="text-sm text-gray-600">
              {escalating
                ? `${sub.subscriptionNo} is already cancelled and keeps working until ${shortDate(sub.currentPeriodEnd)}. This ends it now instead.`
                : `${sub.subscriptionNo} ends. Nothing undoes this: it will not be renewed or resumed, and the school comes back only by being sold a plan again.`}
              {' '}No money is refunded.
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <label className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${escalating ? 'border-gray-200 bg-gray-50' : 'border-gray-200'}`}>
            <input type="checkbox" className="mt-0.5 size-4 accent-orange-600" checked={immediate} disabled={escalating} onChange={(e) => setImmediate(e.target.checked)} />
            <span className="text-sm">
              <span className="font-medium">Stop access now</span>
              <span className="block text-gray-600">{immediate ? 'The period is cut short at this moment and the school stops working at once.' : `Off: the school keeps working until ${shortDate(sub.currentPeriodEnd)}, the time it paid for.`}</span>
            </span>
          </label>

          <Field label="Reason" hint="Kept with the subscription and its history. This is the one change nothing undoes." error={fieldErrors.reason}>
            <textarea className={`${inputClass} ${fieldErrors.reason ? 'border-red-400' : ''} min-h-20 resize-y`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} autoFocus />
          </Field>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Keep it</button>
            <button type="submit" disabled={busy || !reason.trim()} className={submitClass}>{busy ? 'Cancelling…' : escalating ? 'Stop access now' : immediate ? 'Cancel and stop now' : 'Cancel at period end'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { PauseCircle, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { resetAct, selectSubscriptionAct, suspendSubscription } from '../redux/subscriptions/subscriptionsSlice.js'

/**
 * Suspend a school's subscription (plans #19). Every feature is refused from the next request on,
 * and an active school is locked too, which is what actually blocks it. The period is not paused:
 * it still ends when it was going to. A reason is required and is kept on the subscription, on
 * the school and in the history, so whoever finds the school locked can see why.
 */
export default function SuspendSubscriptionDialog({ schoolId, subscription: sub, onClose, onDone }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done } = useSelector(selectSubscriptionAct)
  const [reason, setReason] = useState('')

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onDone() }, [done, onDone])

  function submit(e) {
    e.preventDefault()
    dispatch(suspendSubscription({ schoolId, body: { reason: reason.trim() } }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="suspend-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600"><PauseCircle size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="suspend-title" className="text-lg font-semibold">Suspend the subscription</h2>
            <p className="text-sm text-gray-600">{sub.subscriptionNo}. Every feature is refused and the school is locked from its next request. The period keeps running. Resume puts it back.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
          <Field label="Reason" hint="Which bill, and how far past the grace period. Shown to whoever finds the school locked." error={fieldErrors.reason}>
            <textarea className={`${inputClass} ${fieldErrors.reason ? 'border-red-400' : ''} min-h-20 resize-y`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} autoFocus />
          </Field>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy || !reason.trim()} className={submitClass}>{busy ? 'Suspending…' : 'Suspend'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

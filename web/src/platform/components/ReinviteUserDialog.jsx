import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { MailCheck, Send, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { reinviteUser, resetAct, selectUsersAct } from '../redux/users/usersSlice.js'

/**
 * Send a platform user's invite again (identity #22), for somebody who never verified: the email
 * was lost, or the code ran out. A new password must be typed; it and a new six-digit code go out
 * in one email, and the old password and code stop working. The answer says whether the email
 * went and what happens next, so the box shows that before it closes.
 */
export default function ReinviteUserDialog({ user, onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done, answer } = useSelector(selectUsersAct)
  const [password, setPassword] = useState('')

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function submit(e) {
    e.preventDefault()
    dispatch(reinviteUser({ id: user.userAccountDocsId, password }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="reinvite-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">{done ? <MailCheck size={18} /> : <Send size={18} />}</span>
          <div className="min-w-0 flex-1">
            <h2 id="reinvite-title" className="text-lg font-semibold">{done ? 'Invite sent again' : 'Send the invite again'}</h2>
            <p className="text-sm text-gray-600">{user.fullName}, {user.emailAddress}. A new password and a new code go to them in one email. The old ones stop working.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        {done ? (
          <div className="mt-5 flex flex-col gap-4">
            <p className="rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-700">
              {answer?.emailSent ? 'The email went out.' : 'The email could not be sent; tell them the password another way.'} {answer?.nextStep}
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className={submitClass}>Done</button>
            </div>
          </div>
        ) : (
          <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
            <Field label="New password" hint="At least 8 characters. They are asked to change it when they first sign in." error={fieldErrors.password}>
              <input type="text" autoComplete="off" className={`${inputClass} ${fieldErrors.password ? 'border-red-400' : ''}`} value={password} onChange={(e) => setPassword(e.target.value)} maxLength={72} autoFocus />
            </Field>

            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={busy || password.length < 8} className={submitClass}>{busy ? 'Sending…' : 'Send the invite'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

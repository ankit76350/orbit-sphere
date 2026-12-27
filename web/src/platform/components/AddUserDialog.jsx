import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { MailCheck, UserPlus, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { addUser, resetAct, selectUsersAct } from '../redux/users/usersSlice.js'

/**
 * Add a platform user (identity #19): a new account, made here, that can open these pages. The
 * person typing chooses the first password; it and a six-digit code go to the new person in one
 * email, and they must choose their own password after verifying. An email that already has an
 * account is refused and marked under the field. The answer says whether the email went and what
 * happens next, so the box shows that before it closes.
 */
export default function AddUserDialog({ onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done, answer } = useSelector(selectUsersAct)
  const [form, setForm] = useState({ fullName: '', emailAddress: '', password: '' })
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')
  const ready = form.fullName.trim() && form.emailAddress.trim() && form.password.length >= 8

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function submit(e) {
    e.preventDefault()
    dispatch(addUser({ fullName: form.fullName.trim(), emailAddress: form.emailAddress.trim(), password: form.password }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-user-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">{done ? <MailCheck size={18} /> : <UserPlus size={18} />}</span>
          <div className="min-w-0 flex-1">
            <h2 id="add-user-title" className="text-lg font-semibold">{done ? `${form.fullName.trim()} is on the team` : 'Add a platform user'}</h2>
            <p className="text-sm text-gray-600">A new account that can open these pages. The password and a code go to them in one email, and they choose their own password after verifying.</p>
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
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Name" hint="As it should appear on this page." error={fieldErrors.fullName}>
                <input className={`${inputClass} ${invalid('fullName')}`} value={form.fullName} onChange={set('fullName')} maxLength={120} autoFocus />
              </Field>
              <Field label="Email" hint="Must not have an account already." error={fieldErrors.emailAddress}>
                <input type="email" className={`${inputClass} ${invalid('emailAddress')}`} value={form.emailAddress} onChange={set('emailAddress')} maxLength={254} />
              </Field>
              <Field label="First password" hint="At least 8 characters. Emailed to them; they change it on first sign-in." error={fieldErrors.password}>
                <input type="text" autoComplete="off" className={`${inputClass} ${invalid('password')}`} value={form.password} onChange={set('password')} maxLength={72} />
              </Field>
            </div>

            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={busy || !ready} className={submitClass}>{busy ? 'Adding…' : 'Add and send the invite'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

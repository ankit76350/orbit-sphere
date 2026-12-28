import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { KeyRound, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { changePassword, resetPasswordChange, selectPasswordChange } from '../redux/auth/authSlice.js'

/**
 * The change-password box for the platform area. POST /auth/change-password (#11): the current
 * password, then the new one twice, in one row like every platform box. A 204 keeps this device
 * signed in and signs every other device out.
 *
 * forced: a platform user added with #19 still has the password the admin emailed
 * (mustChangePassword). The box then cannot be closed: no X, no Cancel, no Escape, no backdrop.
 * Their only other way out is signing out.
 */
const EMPTY = { currentPassword: '', newPassword: '', again: '' }

export default function ChangePasswordDialog({ forced = false, onClose, onSignOut }) {
  const dispatch = useDispatch()
  const { busy, done, error, fieldErrors } = useSelector(selectPasswordChange)
  const [form, setForm] = useState(EMPTY)

  // A fresh box every time: no old refusal or "done" from the last visit.
  useEffect(() => { dispatch(resetPasswordChange()) }, [dispatch])
  useEffect(() => {
    if (forced) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [forced, onClose])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')
  const mismatch = form.again && form.again !== form.newPassword
  const ready = form.currentPassword && form.newPassword.length >= 8 && form.again === form.newPassword

  function submit(e) {
    e.preventDefault()
    dispatch(changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={forced ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="change-password-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600"><KeyRound size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="change-password-title" className="text-lg font-semibold">{forced ? 'Choose your own password' : 'Change password'}</h2>
            <p className="text-sm text-gray-600">
              {forced
                ? 'Your password was set for you and sent by email. Choose your own before you carry on. Every other device will be signed out.'
                : 'Your own sign-in password. Every other device will be signed out.'}
            </p>
          </div>
          {!forced && (
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
          )}
        </div>

        {done ? (
          <div className="mt-5 flex flex-col gap-4">
            <p className="rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-700">Password changed. Every other device has been signed out.</p>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className={submitClass}>{forced ? 'Continue' : 'Done'}</button>
            </div>
          </div>
        ) : (
          <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label={forced ? 'The password from the email' : 'Current password'} hint="The one you sign in with now." error={fieldErrors.currentPassword}>
                <input type="password" autoComplete="current-password" className={`${inputClass} ${invalid('currentPassword')}`} value={form.currentPassword} onChange={set('currentPassword')} maxLength={72} autoFocus />
              </Field>
              <Field label="New password" hint="At least 8 characters, and not the current one." error={fieldErrors.newPassword}>
                <input type="password" autoComplete="new-password" className={`${inputClass} ${invalid('newPassword')}`} value={form.newPassword} onChange={set('newPassword')} maxLength={72} />
              </Field>
              <Field label="New password again" hint="The same one, typed again." error={mismatch ? 'The two do not match.' : null}>
                <input type="password" autoComplete="new-password" className={`${inputClass} ${mismatch ? 'border-red-400' : ''}`} value={form.again} onChange={set('again')} maxLength={72} />
              </Field>
            </div>

            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

            <div className="mt-1 flex justify-end gap-2">
              {forced ? (
                <button type="button" onClick={onSignOut} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Sign out</button>
              ) : (
                <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              )}
              <button type="submit" disabled={busy || !ready} className={submitClass}>{busy ? 'Saving…' : 'Change password'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Field, inputClass, submitClass } from './AuthCard.jsx'
import { resendCode, selectResend, selectVerify, verifyEmail } from '../redux/auth/authSlice.js'
import { homeFor } from '../lib/home.js'

/**
 * The 6-digit code box, for POST /auth/verify-email.
 *
 * Straight after sign-up the email is shown with a "Change email" link, the password is asked
 * again, then the code. Opened on its own (/verify-email, for somebody coming back later) the
 * email is a box too. A 200 signs them in; where they go next depends on whether a school is set up.
 */
export default function VerifyEmailForm({ emailAddress = '', onChangeEmail, initialEmail = '' }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { busy, error, fieldErrors } = useSelector(selectVerify)
  const resend = useSelector(selectResend)
  const known = Boolean(emailAddress)
  const [form, setForm] = useState({ emailAddress: emailAddress || initialEmail, password: '', code: '' })

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')

  async function submit(e) {
    e.preventDefault()
    const result = await dispatch(verifyEmail(form))
    if (verifyEmail.fulfilled.match(result)) {
      // A platform user with no school goes to the platform. Otherwise no school yet means the
      // owner sets one up next, and with one they are in.
      navigate(homeFor(result.payload), { replace: true })
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {known ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
          <span className="min-w-0 truncate font-medium text-gray-900">{emailAddress}</span>
          {onChangeEmail && (
            <button type="button" onClick={onChangeEmail} className="shrink-0 font-medium text-orange-700 hover:underline">Change email</button>
          )}
        </div>
      ) : (
        <Field label="Email" hint="The one you signed up with." error={fieldErrors.emailAddress}>
          <input className={`${inputClass} ${invalid('emailAddress')}`} value={form.emailAddress} onChange={set('emailAddress')} type="email" autoComplete="email" />
        </Field>
      )}
      <Field label="Password" hint="The one you chose at sign-up." error={fieldErrors.password}>
        <input className={`${inputClass} ${invalid('password')}`} value={form.password} onChange={set('password')} type="password" autoComplete="current-password" />
      </Field>
      <Field label="6-digit code" hint="From the email. It works for 5 minutes." error={fieldErrors.code}>
        <input
          className={`${inputClass} text-center text-xl tracking-[0.4em] ${invalid('code')}`}
          value={form.code}
          onChange={set('code')}
          inputMode="numeric"
          maxLength={6}
          placeholder="••••••"
          autoComplete="one-time-code"
          autoFocus
        />
      </Field>

      {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

      {/* #3: a new code to the same email. The backend's own words say what happened, or how long to wait. */}
      <div className="flex flex-col gap-1 text-sm">
        <div className="flex items-center gap-1 text-gray-600">
          <span>Didn't get it?</span>
          <button
            type="button"
            onClick={() => dispatch(resendCode({ emailAddress: form.emailAddress }))}
            disabled={resend.busy || !form.emailAddress}
            className="font-medium text-orange-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resend.busy ? 'Sending…' : 'Send a new code'}
          </button>
        </div>
        {resend.message && (
          <p className={`rounded-xl px-3.5 py-2.5 text-sm ${resend.ok ? 'bg-gray-50 text-gray-600' : 'bg-red-50 text-red-700'}`}>{resend.message}</p>
        )}
      </div>

      <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy || form.code.length < 6 || !form.password}>
        {busy ? 'Checking…' : 'Confirm'}
      </button>
    </form>
  )
}

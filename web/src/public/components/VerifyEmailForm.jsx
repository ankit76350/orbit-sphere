import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Field, inputClass, submitClass } from './AuthCard.jsx'
import { selectVerify, verifyEmail } from '../auth/authSlice.js'

/**
 * The 6-digit code box, for POST /auth/verify-email.
 *
 * Straight after sign-up the email and password are already known, so only the code is asked.
 * Opened on its own (/verify-email, for somebody coming back later) it asks for all three.
 * A 200 signs them in; where they go next depends on whether a school is set up yet.
 */
export default function VerifyEmailForm({ emailAddress = '', password = '' }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { busy, error, fieldErrors } = useSelector(selectVerify)
  const known = Boolean(emailAddress && password)
  const [form, setForm] = useState({ emailAddress, password, code: '' })

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')

  async function submit(e) {
    e.preventDefault()
    const result = await dispatch(verifyEmail(form))
    if (verifyEmail.fulfilled.match(result)) {
      // No school yet means the owner sets one up next; otherwise they are in.
      navigate(result.payload.needsSchoolSetup ? '/school-setup' : '/school', { replace: true })
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {known && (
        <div className="flex items-center justify-between rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
          <span className="text-gray-600">Email</span>
          <span className="font-medium text-gray-900">{emailAddress}</span>
        </div>
      )}
      {!known && (
        <>
          <Field label="Email" hint="The one you signed up with." error={fieldErrors.emailAddress}>
            <input className={`${inputClass} ${invalid('emailAddress')}`} value={form.emailAddress} onChange={set('emailAddress')} type="email" autoComplete="email" />
          </Field>
          <Field label="Password" hint="The one you chose at sign-up." error={fieldErrors.password}>
            <input className={`${inputClass} ${invalid('password')}`} value={form.password} onChange={set('password')} type="password" autoComplete="current-password" />
          </Field>
        </>
      )}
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

      <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy || form.code.length < 6}>
        {busy ? 'Checking…' : 'Confirm'}
      </button>
    </form>
  )
}

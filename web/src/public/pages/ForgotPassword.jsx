import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { AuthCard, Field, inputClass, submitClass } from '../components/AuthCard.jsx'
import {
  forgotPassword, resetPassword, resendCode, resetForgot,
  selectForgot, selectReset, selectResend,
} from '../redux/auth/authSlice.js'
import { homeFor } from '../lib/home.js'

/**
 * Two steps on one page.
 *   1. Email -> POST /auth/forgot-password (#9). The backend says whether a code went out.
 *   2. Code and a new password -> POST /auth/reset-password (#10). A 200 signs them in on this
 *      device and out everywhere else, so they land in their school straight away.
 */
export default function ForgotPassword() {
  const forgot = useSelector(selectForgot)
  return forgot.sentTo ? <ChooseNewPassword emailAddress={forgot.sentTo} /> : <AskEmail />
}

function AskEmail() {
  const dispatch = useDispatch()
  const { busy, message, fieldErrors } = useSelector(selectForgot)
  const [emailAddress, setEmailAddress] = useState('')

  function submit(e) {
    e.preventDefault()
    dispatch(forgotPassword({ emailAddress: emailAddress.trim() }))
  }

  return (
    <AuthCard
      title="Forgot your password?"
      sub="Enter your email and we will send a 6-digit code."
      footer={<>Remembered it? <Link to="/sign-in" className="font-medium text-orange-700 hover:underline">Sign in</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label="Email" error={fieldErrors.emailAddress}>
          <input className={`${inputClass} ${fieldErrors.emailAddress ? 'border-red-400' : ''}`} value={emailAddress} onChange={(e) => setEmailAddress(e.target.value)} type="email" autoComplete="email" placeholder="you@school.in" autoFocus />
        </Field>
        {message && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{message}</p>}
        <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy || !emailAddress}>
          {busy ? 'Sending…' : 'Send the code'}
        </button>
      </form>
    </AuthCard>
  )
}

function ChooseNewPassword({ emailAddress }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { busy, error, fieldErrors } = useSelector(selectReset)
  const { message: sentMessage } = useSelector(selectForgot)
  const resend = useSelector(selectResend)
  const [form, setForm] = useState({ code: '', newPassword: '' })

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')

  async function submit(e) {
    e.preventDefault()
    const result = await dispatch(resetPassword({ login: emailAddress, ...form }))
    if (resetPassword.fulfilled.match(result)) navigate(homeFor(result.payload), { replace: true })
  }

  return (
    <AuthCard
      title="Check your email"
      sub={sentMessage}
      footer={<>Remembered it? <Link to="/sign-in" className="font-medium text-orange-700 hover:underline">Sign in</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm">
          <span className="min-w-0 truncate font-medium text-gray-900">{emailAddress}</span>
          <button type="button" onClick={() => dispatch(resetForgot())} className="shrink-0 font-medium text-orange-700 hover:underline">Change email</button>
        </div>
        <Field label="6-digit code" hint="From the email. It works for 15 minutes." error={fieldErrors.code}>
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
        <Field label="New password" hint="At least 8 characters." error={fieldErrors.newPassword}>
          <input className={`${inputClass} ${invalid('newPassword')}`} value={form.newPassword} onChange={set('newPassword')} type="password" autoComplete="new-password" />
        </Field>

        {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

        <div className="flex flex-col gap-1 text-sm">
          <div className="flex items-center gap-1 text-gray-600">
            <span>Didn't get it?</span>
            <button
              type="button"
              onClick={() => dispatch(resendCode({ emailAddress, purpose: 'RESET_PASSWORD' }))}
              disabled={resend.busy}
              className="font-medium text-orange-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resend.busy ? 'Sending…' : 'Send a new code'}
            </button>
          </div>
          {resend.message && (
            <p className={`rounded-xl px-3.5 py-2.5 text-sm ${resend.ok ? 'bg-gray-50 text-gray-600' : 'bg-red-50 text-red-700'}`}>{resend.message}</p>
          )}
        </div>

        <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy || form.code.length < 6 || !form.newPassword}>
          {busy ? 'Saving…' : 'Set the new password'}
        </button>
      </form>
    </AuthCard>
  )
}

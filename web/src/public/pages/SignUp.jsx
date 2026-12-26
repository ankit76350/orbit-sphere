import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { MailCheck } from 'lucide-react'
import { AuthCard, Field, inputClass, submitClass } from '../components/AuthCard.jsx'
import { resetSignUp, selectSignUp, signUp } from '../auth/authSlice.js'

const EMPTY = { fullName: '', emailAddress: '', phoneCountryCode: '+91', phoneNumber: '', password: '' }

/**
 * POST /auth/sign-up. On 201 a 6-digit code is emailed and the "check your email" card replaces
 * the form. Entering the code (/auth/verify-email) and setting up the school come next.
 */
export default function SignUp() {
  const dispatch = useDispatch()
  const { busy, done, error, fieldErrors } = useSelector(selectSignUp)
  const [form, setForm] = useState(EMPTY)

  // Opening the page fresh starts from a clean form, not a refusal left by an earlier visit.
  useEffect(() => () => dispatch(resetSignUp()), [dispatch])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')

  function submit(e) {
    e.preventDefault()
    dispatch(signUp(form))
  }

  if (done) {
    return (
      <AuthCard
        title="Check your email"
        sub={done.nextStep}
        footer={<button type="button" onClick={() => dispatch(resetSignUp())} className="font-medium text-orange-700 hover:underline">Use a different email</button>}
      >
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-gray-50 text-gray-600"><MailCheck size={22} /></span>
          <p className="text-sm text-gray-600">
            {done.codeEmailed
              ? `We sent a 6-digit code to ${form.emailAddress}. Enter it on the next screen to confirm your account.`
              : 'The code could not be emailed right now. Ask for a new one in a minute.'}
          </p>
          <Link to="/sign-in" className={`${submitClass} text-center`}>Continue</Link>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Create your account"
      sub="You set up your school in the next step."
      footer={<>Already have an account? <Link to="/sign-in" className="font-medium text-orange-700 hover:underline">Sign in</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label="Your full name" error={fieldErrors.fullName}>
          <input className={`${inputClass} ${invalid('fullName')}`} value={form.fullName} onChange={set('fullName')} placeholder="Priya Sharma" autoComplete="name" />
        </Field>
        <Field label="Email" hint="We will send a code here to confirm it is yours." error={fieldErrors.emailAddress}>
          <input className={`${inputClass} ${invalid('emailAddress')}`} value={form.emailAddress} onChange={set('emailAddress')} type="email" placeholder="you@school.in" autoComplete="email" />
        </Field>
        <Field label="Mobile number" hint="Optional." error={fieldErrors.phoneNumber || fieldErrors.phoneCountryCode}>
          <div className="flex gap-2">
            <input className={`${inputClass} w-20 shrink-0 ${invalid('phoneCountryCode')}`} value={form.phoneCountryCode} onChange={set('phoneCountryCode')} autoComplete="tel-country-code" />
            <input className={`${inputClass} ${invalid('phoneNumber')}`} value={form.phoneNumber} onChange={set('phoneNumber')} placeholder="98290 11223" autoComplete="tel-national" />
          </div>
        </Field>
        <Field label="Password" hint="At least 8 characters." error={fieldErrors.password}>
          <input className={`${inputClass} ${invalid('password')}`} value={form.password} onChange={set('password')} type="password" autoComplete="new-password" />
        </Field>

        {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

        <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy}>
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
        <p className="text-center text-xs text-gray-400">By continuing you agree to our Terms and Privacy policy.</p>
      </form>
    </AuthCard>
  )
}

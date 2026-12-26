import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { AuthCard, Field, inputBase, inputClass, submitClass } from '../components/AuthCard.jsx'
import { resetSignUp, selectSignUp, signUp } from '../auth/authSlice.js'
import VerifyEmailForm from '../components/VerifyEmailForm.jsx'
import CountryCodeSelect from '../components/CountryCodeSelect.jsx'
import { defaultCountry } from '../data/countries.js'

const EMPTY = { fullName: '', emailAddress: '', phoneCountryCode: defaultCountry.dial, phoneNumber: '', password: '' }

/**
 * POST /auth/sign-up. On 201 a 6-digit code is emailed and the code box replaces the form: the
 * email and password just typed go with the code to /auth/verify-email, so they are not asked twice.
 */
export default function SignUp() {
  const dispatch = useDispatch()
  const { busy, done, error, fieldErrors } = useSelector(selectSignUp)
  const [form, setForm] = useState(EMPTY)
  // The picked country, for the flag and name; only its dial code is sent.
  const [country, setCountry] = useState(defaultCountry)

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
        sub={done.codeEmailed ? `We sent a 6-digit code to .` : `We could not email a code to  right now. Ask for a new one in a minute.`}
        footer={<button type="button" onClick={() => dispatch(resetSignUp())} className="font-medium text-orange-700 hover:underline">Use a different email</button>}
      >
        <VerifyEmailForm emailAddress={form.emailAddress} password={form.password} />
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
            <CountryCodeSelect value={country} invalid={Boolean(fieldErrors.phoneCountryCode)} onChange={(c) => { setCountry(c); setForm({ ...form, phoneCountryCode: c.dial }) }} />
            <input className={`${inputBase} min-w-0 flex-1 ${invalid('phoneNumber')}`} value={form.phoneNumber} onChange={set('phoneNumber')} placeholder="98290 11223" autoComplete="tel-national" />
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

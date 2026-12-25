import { Link } from 'react-router-dom'
import { AuthCard, Field, inputClass, submitClass } from '../components/AuthCard.jsx'

/**
 * Matches the backend: POST /auth/sign-up with
 * { fullName, emailAddress, phoneCountryCode, phoneNumber, password }. Not wired yet.
 * A code is emailed, then /auth/verify-email, then /auth/school-setup creates the school.
 */
export default function SignUp() {
  return (
    <AuthCard
      title="Create your account"
      sub="You set up your school in the next step."
      footer={<>Already have an account? <Link to="/sign-in" className="font-medium text-orange-700 hover:underline">Sign in</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label="Your full name">
          <input className={inputClass} name="fullName" placeholder="Priya Sharma" autoComplete="name" />
        </Field>
        <Field label="Email" hint="We will send a code here to confirm it is yours.">
          <input className={inputClass} name="emailAddress" type="email" placeholder="you@school.in" autoComplete="email" />
        </Field>
        <Field label="Mobile number">
          <div className="flex gap-2">
            <input className={`${inputClass} w-20 shrink-0`} name="phoneCountryCode" defaultValue="+91" />
            <input className={inputClass} name="phoneNumber" placeholder="98290 11223" autoComplete="tel-national" />
          </div>
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <input className={inputClass} name="password" type="password" autoComplete="new-password" />
        </Field>
        <button className={submitClass} type="submit">Create account</button>
        <p className="text-center text-xs text-gray-400">By continuing you agree to our Terms and Privacy policy.</p>
      </form>
    </AuthCard>
  )
}

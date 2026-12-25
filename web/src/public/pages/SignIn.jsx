import { Link } from 'react-router-dom'
import { AuthCard, Field, inputClass, submitClass } from '../components/AuthCard.jsx'

/** Matches the backend: POST /auth/sign-in with { login, password }. Not wired yet. */
export default function SignIn() {
  return (
    <AuthCard
      title="Welcome back"
      sub="Sign in to your school's account."
      footer={<>New here? <Link to="/sign-up" className="font-medium text-orange-700 hover:underline">Create an account</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
        <Field label="Email or phone">
          <input className={inputClass} name="login" placeholder="you@school.in" autoComplete="username" />
        </Field>
        <Field label="Password">
          <input className={inputClass} name="password" type="password" placeholder="Your password" autoComplete="current-password" />
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-gray-600"><input type="checkbox" className="accent-orange-600" /> Keep me signed in</label>
          <Link to="/forgot-password" className="font-medium text-orange-700 hover:underline">Forgot password?</Link>
        </div>
        <button className={submitClass} type="submit">Sign in</button>
      </form>
    </AuthCard>
  )
}

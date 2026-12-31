import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { AuthCard, Field, inputClass, submitClass } from '../components/AuthCard.jsx'
import { selectSignIn, signIn } from '../redux/auth/authSlice.js'
import { homeFor } from '../lib/home.js'

/**
 * POST /auth/sign-in with { login, password }. A 200 sets the cookies and opens the school area,
 * which asks /auth/me who it is and whether a school still needs setting up. EMAIL_NOT_VERIFIED gets a link straight to the code page with the email
 * filled in; ACCOUNT_LOCKED and the rest show the backend's own sentence.
 */
export default function SignIn() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { busy, error, code, fieldErrors } = useSelector(selectSignIn)
  const [form, setForm] = useState({ login: '', password: '' })

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')

  async function submit(e) {
    e.preventDefault()
    const result = await dispatch(signIn(form))
    if (signIn.fulfilled.match(result)) navigate(homeFor(result.payload), { replace: true })
  }

  const notVerified = code === 'EMAIL_NOT_VERIFIED'

  return (
    <AuthCard
      title="Welcome back"
      sub="Sign in to your school's account."
      footer={<>New here? <Link to="/sign-up" className="font-medium text-orange-700 hover:underline">Create an account</Link>. Invited by a school? <Link to="/accept-invite" className="font-medium text-orange-700 hover:underline">Accept the invite</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label="Email or phone" error={fieldErrors.login}>
          <input className={`${inputClass} ${invalid('login')}`} value={form.login} onChange={set('login')} placeholder="you@school.in" autoComplete="username" />
        </Field>
        <Field label="Password" error={fieldErrors.password}>
          <input className={`${inputClass} ${invalid('password')}`} value={form.password} onChange={set('password')} type="password" placeholder="Your password" autoComplete="current-password" />
        </Field>
        <div className="flex justify-end text-sm">
          <Link to="/forgot-password" className="font-medium text-orange-700 hover:underline">Forgot password?</Link>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
            {notVerified && form.login.includes('@') && (
              <>
                {' '}
                <Link to={`/verify-email?email=${encodeURIComponent(form.login.trim())}`} className="font-medium underline">Enter the code</Link>
              </>
            )}
          </div>
        )}

        <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy || !form.login || !form.password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthCard>
  )
}

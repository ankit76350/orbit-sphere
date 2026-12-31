import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { AuthCard, Field, inputClass, submitClass } from '../components/AuthCard.jsx'
import { acceptInvite, selectAccept } from '../redux/auth/authSlice.js'
import { homeFor } from '../lib/home.js'

/**
 * POST /auth/accept-invite (identity #13): a staff member a school invited enters the email or
 * phone the school has for them, the 6-digit code from the invite email, and a password. Somebody
 * new chooses their password here; somebody who already has an Orbit Sphere login types their own,
 * which an invite can never change. A 200 signs them in with that school open.
 *
 * ?login= fills the first box in, for a link from the invite email.
 */
export default function AcceptInvite() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { busy, error, code, fieldErrors } = useSelector(selectAccept)
  const [form, setForm] = useState({ login: params.get('login') || '', code: '', password: '' })

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const invalid = (key) => (fieldErrors[key] ? 'border-red-400' : '')

  async function submit(e) {
    e.preventDefault()
    const result = await dispatch(acceptInvite({ login: form.login.trim(), code: form.code.trim(), password: form.password }))
    if (acceptInvite.fulfilled.match(result)) navigate(homeFor(result.payload), { replace: true })
  }

  // Their own password was wrong: they already have a login, and forgot password is the way out.
  const ownPasswordWrong = code === 'INVALID_CREDENTIALS'

  return (
    <AuthCard
      title="Accept your invite"
      sub="A school has invited you to use Orbit Sphere."
      footer={<>Not invited? <Link to="/sign-in" className="font-medium text-orange-700 hover:underline">Sign in</Link></>}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label="Email or phone" hint="The one the school has on your record." error={fieldErrors.login}>
          <input className={`${inputClass} ${invalid('login')}`} value={form.login} onChange={set('login')} placeholder="you@school.in" autoComplete="username" autoFocus={!form.login} />
        </Field>
        <Field label="Code" hint="The 6 digits from the invite email. It works for 7 days." error={fieldErrors.code}>
          <input className={`${inputClass} ${invalid('code')} tracking-[0.3em]`} value={form.code} onChange={set('code')} inputMode="numeric" maxLength={6} placeholder="000000" autoComplete="one-time-code" autoFocus={Boolean(form.login)} />
        </Field>
        <Field label="Password" hint="New here: choose one, at least 8 characters. Already have an Orbit Sphere login: your own password." error={fieldErrors.password}>
          <input className={`${inputClass} ${invalid('password')}`} value={form.password} onChange={set('password')} type="password" placeholder="Your password" autoComplete="new-password" />
        </Field>

        {error && (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
            {ownPasswordWrong && (
              <>
                {' '}
                <Link to="/forgot-password" className="font-medium underline">Forgot password?</Link>
              </>
            )}
          </div>
        )}

        <button className={`${submitClass} disabled:cursor-not-allowed disabled:opacity-50`} type="submit" disabled={busy || !form.login || form.code.trim().length < 6 || !form.password}>
          {busy ? 'Joining…' : 'Accept and sign in'}
        </button>
      </form>
    </AuthCard>
  )
}

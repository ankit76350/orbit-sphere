import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Orbit } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { selectAuthError, selectAuthStatus, selectMe, selectSigningIn, signIn } from '../redux/auth/authSlice.js'
import AccessKeyModal from '../components/AccessKeyModal.jsx'
import { base } from '../nav.js'

const inputClass =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-600 focus:ring-2 focus:ring-orange-100'

/** Platform sign-in. The access key box comes first; the login form is drawn only once it is right. */
export default function SignIn() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const status = useSelector(selectAuthStatus)
  const busy = useSelector(selectSigningIn)
  const error = useSelector(selectAuthError)
  const navigate = useNavigate()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  // In memory only: a reload asks for the key again, which is the point of asking at all.
  const [unlocked, setUnlocked] = useState(false)

  if (status === 'ready' && me) return <Navigate to={base} replace />
  if (!unlocked) return <div className="min-h-full bg-gray-50"><AccessKeyModal onUnlock={() => setUnlocked(true)} /></div>

  async function submit(e) {
    e.preventDefault()
    const result = await dispatch(signIn({ login, password }))
    if (signIn.fulfilled.match(result)) navigate(base, { replace: true })
    // A refusal is already in the store as `error`, and shown below the form.
  }

  return (
    <div className="grid min-h-full place-items-center bg-gray-50 px-4 py-12">
      <div className="flex w-full max-w-[400px] flex-col items-center">
        <span className="grid size-11 place-items-center rounded-xl bg-orange-600 text-white"><Orbit size={22} /></span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Sign in to the platform</h1>
        <p className="mt-1 text-sm text-gray-600">Orbit Sphere team only.</p>

        <form onSubmit={submit} className="mt-6 flex w-full flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Email or phone</span>
            <input className={inputClass} value={login} onChange={(e) => setLogin(e.target.value)} placeholder="you@orbitsphere.in" autoComplete="username" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Password</span>
            <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>

          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

          <button type="submit" disabled={busy || !login || !password}
            className="mt-1 w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}

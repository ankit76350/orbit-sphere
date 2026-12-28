import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Outlet } from 'react-router-dom'
import { Orbit, ArrowRight, LogOut } from 'lucide-react'
import { links } from '../nav.js'
import SignOutDialog from '../components/SignOutDialog.jsx'
import { checkMe, selectMe, selectMeStatus, signOut } from '../redux/auth/authSlice.js'
import { homeFor, homeLabel } from '../lib/home.js'

/**
 * Top bar and footer for the public pages. The top bar asks /auth/me once: a person who is
 * already signed in gets "Go to your school" and Sign out where everybody else sees Sign in and
 * Get started.
 */
export default function PublicShell() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const meStatus = useSelector(selectMeStatus)
  const [askingOut, setAskingOut] = useState(false)
  useEffect(() => {
    if (meStatus === 'unknown') dispatch(checkMe())
  }, [dispatch, meStatus])

  return (
    <div className="flex min-h-full flex-col bg-white">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-6 px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-orange-600 text-white"><Orbit size={18} /></span>
            <span className="text-[15px] font-semibold">Orbit Sphere</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-gray-600 md:flex">
            {links.map((l) => <a key={l.to} href={l.to} className="hover:text-gray-900">{l.label}</a>)}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {me ? (
              <>
                <span className="hidden text-sm text-gray-600 sm:block">{me.fullName}</span>
                {/* A new tab: the school app is a separate workspace, and the marketing page stays open. */}
                <a href={homeFor(me)} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-orange-700">
                  {homeLabel(me)} <ArrowRight size={15} />
                </a>
                <button onClick={() => setAskingOut(true)} className="grid size-9 place-items-center rounded-xl text-gray-600 hover:bg-gray-50 hover:text-gray-900" aria-label="Sign out" title="Sign out">
                  <LogOut size={17} />
                </button>
              </>
            ) : meStatus === 'ready' && (
              <>
                <Link to="/sign-in" className="rounded-xl px-3.5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900">Sign in</Link>
                <Link to="/sign-up" className="rounded-xl bg-orange-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-orange-700">Get started</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {askingOut && <SignOutDialog onCancel={() => setAskingOut(false)} onConfirm={() => { setAskingOut(false); dispatch(signOut()) }} />}

      <main className="flex-1">
        <Outlet />
      </main>

      <footer id="contact" className="border-t border-gray-200">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-gray-600">
          <div className="flex items-center gap-2">
            <Orbit size={16} />
            <span>Orbit Sphere · School management, made simple</span>
          </div>
          <div className="flex gap-6">
            <a href="mailto:hello@orbitsphere.example" className="hover:text-gray-900">hello@orbitsphere.example</a>
            <a href="#" className="hover:text-gray-900">Privacy</a>
            <a href="#" className="hover:text-gray-900">Terms</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

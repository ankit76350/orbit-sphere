import { useEffect } from 'react'
import { Provider, useDispatch, useSelector } from 'react-redux'
import { Navigate, Outlet, Route } from 'react-router-dom'
import AppShell from './layout/AppShell.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Dashboard from './pages/Dashboard.jsx'
import SchoolSetup from './pages/SchoolSetup.jsx'
import Students from './pages/Students.jsx'
import { store } from './store.js'
import { checkMe, selectAuthStatus, selectMe, signOut } from './auth/authSlice.js'
import { nav, bottomNav, base } from './nav.js'
import { school } from './data/mock.js'

/** Screens that exist. Anything in the menu but not here shows a "coming next" card. */
const built = {
  [base]: <Dashboard />,
  [`${base}/students`]: <Students />,
}

/**
 * Every school page needs a sign-in (the cookie), or it sends you to the public /sign-in.
 * Once /auth/me answers, needsSchoolSetup decides between the setup form and the real pages.
 */
function SchoolArea() {
  return (
    <Provider store={store}>
      <WhoAmI>
        <Outlet />
      </WhoAmI>
    </Provider>
  )
}

/** Asks the backend who is signed in, once, when the school area opens. */
function WhoAmI({ children }) {
  const dispatch = useDispatch()
  const status = useSelector(selectAuthStatus)
  useEffect(() => {
    if (status === 'unknown') dispatch(checkMe())
  }, [dispatch, status])
  return children
}

/** Waits for /auth/me, then either shows the page or sends the person where they belong. */
function SignedIn({ needsSetup, children }) {
  const me = useSelector(selectMe)
  const status = useSelector(selectAuthStatus)

  if (status !== 'ready') {
    return <div className="grid min-h-full place-items-center text-sm text-gray-400">Checking who you are…</div>
  }
  if (!me) return <Navigate to="/sign-in" replace />
  if (me.needsSchoolSetup && !needsSetup) return <Navigate to={`${base}/setup`} replace />
  if (!me.needsSchoolSetup && needsSetup) return <Navigate to={base} replace />
  return children
}

/** What the top bar calls the person: the membership's kind, in plain words. */
const roleWords = { STAFF: 'Staff', GUARDIAN: 'Parent' }

function SchoolShell() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const current = me.current
  const initials = me.fullName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <AppShell
      brand={{ name: current?.schoolName ?? 'Orbit Sphere', sub: 'School' }}
      nav={nav}
      bottomNav={bottomNav}
      user={{ name: me.fullName, role: current?.accountOwner ? 'Owner' : (roleWords[current?.personType] ?? 'Member'), initials }}
      context={school.academicYear}
      searchHint="Search a student, staff or class"
      onSignOut={() => dispatch(signOut())}
    />
  )
}

export function schoolRoutes() {
  return (
    <Route element={<SchoolArea />}>
      <Route path={`${base}/setup`} element={<SignedIn needsSetup><SchoolSetup /></SignedIn>} />
      <Route element={<SignedIn><SchoolShell /></SignedIn>}>
        {[...nav, ...bottomNav].map((item) => (
          <Route key={item.to} path={item.to} element={built[item.to] ?? <ComingSoon label={item.label} hint={item.hint} />} />
        ))}
      </Route>
    </Route>
  )
}

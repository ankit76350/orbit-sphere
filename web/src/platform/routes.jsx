import { useCallback, useEffect, useState } from 'react'
import { Provider, useDispatch, useSelector } from 'react-redux'
import { Navigate, Outlet, Route } from 'react-router-dom'
import AppShell from './layout/AppShell.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Schools from './pages/Schools.jsx'
import SchoolDetail from './pages/SchoolDetail.jsx'
import Plans from './pages/Plans.jsx'
import PlanDetail from './pages/PlanDetail.jsx'
import SchoolSubscription from './pages/SchoolSubscription.jsx'
import PlatformUsers from './pages/PlatformUsers.jsx'
import SignIn from './pages/SignIn.jsx'
import ChangePasswordDialog from './components/ChangePasswordDialog.jsx'
import { store } from './redux/store.js'
import { checkMe, selectAuthStatus, selectMe, signOut } from './redux/auth/authSlice.js'
import { useKeepSignedIn } from './lib/keepSignedIn.js'
import { nav, bottomNav, base } from './nav.js'

const built = {
  [base]: <Dashboard />,
  [`${base}/schools`]: <Schools />,
  [`${base}/plans`]: <Plans />,
  [`${base}/users`]: <PlatformUsers />,
}

/**
 * Two doors:
 *   1. /platform/sign-in asks for the access key, then shows the login form.
 *   2. every other platform page needs a platform sign-in (the cookie), or it sends you to door 1.
 * The key is never asked for again once you are signed in.
 */
function PlatformArea() {
  return (
    <Provider store={store}>
      <WhoAmI>
        <Outlet />
      </WhoAmI>
    </Provider>
  )
}

/** Asks the backend who is signed in, once, when the platform area opens. */
function WhoAmI({ children }) {
  const dispatch = useDispatch()
  const status = useSelector(selectAuthStatus)
  const me = useSelector(selectMe)
  useEffect(() => {
    if (status === 'unknown') dispatch(checkMe())
  }, [dispatch, status])

  // Keeps the cookies fresh while they are here; if a renewal is refused, asks again who they are.
  const askAgain = useCallback(() => dispatch(checkMe()), [dispatch])
  useKeepSignedIn(Boolean(me), askAgain)
  return children
}

function PlatformShell() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const status = useSelector(selectAuthStatus)
  // null, 'own' (opened from the top bar) or 'forced' (mustChangePassword). 'forced' stays after the
  // change until they press Continue, so they see that it worked.
  const [passwordBox, setPasswordBox] = useState(null)
  const mustChange = Boolean(me?.mustChangePassword)
  useEffect(() => {
    if (mustChange) setPasswordBox('forced')
  }, [mustChange])

  if (status !== 'ready') {
    return <div className="grid min-h-full place-items-center text-sm text-gray-400">Checking who you are…</div>
  }
  if (!me) {
    return <Navigate to={`${base}/sign-in`} replace />
  }

  const initials = me.fullName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  // A platform user added with #19 still has the password the admin emailed: they choose their own
  // before anything else, in a box that cannot be closed.
  const box = mustChange ? 'forced' : passwordBox
  return (
    <>
      <AppShell
        brand={{ name: 'Orbit Sphere', sub: 'Platform' }}
        nav={nav}
        bottomNav={bottomNav}
        user={{ name: me.fullName, role: 'Platform user', initials }}
        searchHint="Search a school"
        onSignOut={() => dispatch(signOut())}
        onChangePassword={() => setPasswordBox('own')}
      />
      {box && (
        <ChangePasswordDialog
          forced={box === 'forced'}
          onClose={() => setPasswordBox(null)}
          onSignOut={() => dispatch(signOut())}
        />
      )}
    </>
  )
}

export function platformRoutes() {
  return (
    <Route element={<PlatformArea />}>
      <Route path={`${base}/sign-in`} element={<SignIn />} />
      <Route element={<PlatformShell />}>
        {[...nav, ...bottomNav].map((item) => (
          <Route key={item.to} path={item.to} element={built[item.to] ?? <ComingSoon label={item.label} hint={item.hint} />} />
        ))}
        <Route path={`${base}/schools/:schoolId`} element={<SchoolDetail />} />
        <Route path={`${base}/plans/schools/:schoolId`} element={<SchoolSubscription />} />
        <Route path={`${base}/plans/:code`} element={<PlanDetail />} />
      </Route>
    </Route>
  )
}

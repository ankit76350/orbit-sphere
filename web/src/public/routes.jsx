import { Provider, useSelector } from 'react-redux'
import { Navigate, Outlet, Route } from 'react-router-dom'
import PublicShell from './layout/PublicShell.jsx'
import Landing from './pages/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import SignUp from './pages/SignUp.jsx'
import VerifyEmail from './pages/VerifyEmail.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import AcceptInvite from './pages/AcceptInvite.jsx'
import { store } from './redux/store.js'
import { selectMe, selectMeStatus } from './redux/auth/authSlice.js'
import { homeFor } from './lib/home.js'

function PublicArea() {
  return (
    <Provider store={store}>
      <Outlet />
    </Provider>
  )
}

/**
 * Sign in, sign up and the code page are for people who are not signed in. Somebody who already is,
 * typing /sign-in into the address bar, is sent to their school (or the platform) instead. The shell has already asked
 * /auth/me, so this only waits for that answer.
 */
function GuestOnly({ children }) {
  const me = useSelector(selectMe)
  const meStatus = useSelector(selectMeStatus)
  if (meStatus !== 'ready') return null
  if (me) return <Navigate to={homeFor(me)} replace />
  return children
}

export function publicRoutes() {
  return (
    <Route element={<PublicArea />}>
      <Route element={<PublicShell />}>
        <Route path="/" element={<Landing />} />
        <Route path="/sign-in" element={<GuestOnly><SignIn /></GuestOnly>} />
        <Route path="/sign-up" element={<GuestOnly><SignUp /></GuestOnly>} />
        <Route path="/verify-email" element={<GuestOnly><VerifyEmail /></GuestOnly>} />
        <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
        <Route path="/accept-invite" element={<GuestOnly><AcceptInvite /></GuestOnly>} />
      </Route>
    </Route>
  )
}

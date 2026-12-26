import { Provider } from 'react-redux'
import { Outlet, Route } from 'react-router-dom'
import PublicShell from './layout/PublicShell.jsx'
import Landing from './pages/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import SignUp from './pages/SignUp.jsx'
import VerifyEmail from './pages/VerifyEmail.jsx'
import { store } from './redux/store.js'

function PublicArea() {
  return (
    <Provider store={store}>
      <Outlet />
    </Provider>
  )
}

export function publicRoutes() {
  return (
    <Route element={<PublicArea />}>
      <Route element={<PublicShell />}>
        <Route path="/" element={<Landing />} />
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/sign-up" element={<SignUp />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
      </Route>
    </Route>
  )
}

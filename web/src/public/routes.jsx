import { Route } from 'react-router-dom'
import PublicShell from './layout/PublicShell.jsx'
import Landing from './pages/Landing.jsx'
import SignIn from './pages/SignIn.jsx'
import SignUp from './pages/SignUp.jsx'

export function publicRoutes() {
  return (
    <Route element={<PublicShell />}>
      <Route path="/" element={<Landing />} />
      <Route path="/sign-in" element={<SignIn />} />
      <Route path="/sign-up" element={<SignUp />} />
    </Route>
  )
}

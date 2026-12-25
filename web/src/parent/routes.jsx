import { Route } from 'react-router-dom'
import AppShell from './layout/AppShell.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Home from './pages/Home.jsx'
import { nav, bottomNav, base } from './nav.js'
import { user, school } from './data/mock.js'

const built = {
  [base]: <Home />,
}

function ParentShell() {
  return (
    <AppShell
      brand={{ name: school.name, sub: 'Parent' }}
      nav={nav}
      bottomNav={bottomNav}
      user={user}
    />
  )
}

export function parentRoutes() {
  return (
    <Route element={<ParentShell />}>
      {[...nav, ...bottomNav].map((item) => (
        <Route key={item.to} path={item.to} element={built[item.to] ?? <ComingSoon label={item.label} hint={item.hint} />} />
      ))}
    </Route>
  )
}

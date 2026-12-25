import { Route } from 'react-router-dom'
import AppShell from './layout/AppShell.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Dashboard from './pages/Dashboard.jsx'
import { nav, bottomNav, base } from './nav.js'
import { user } from './data/mock.js'

const built = {
  [base]: <Dashboard />,
}

function PlatformShell() {
  return (
    <AppShell
      brand={{ name: 'Orbit Sphere', sub: 'Platform' }}
      nav={nav}
      bottomNav={bottomNav}
      user={user}
      searchHint="Search a school"
    />
  )
}

export function platformRoutes() {
  return (
    <Route element={<PlatformShell />}>
      {[...nav, ...bottomNav].map((item) => (
        <Route key={item.to} path={item.to} element={built[item.to] ?? <ComingSoon label={item.label} hint={item.hint} />} />
      ))}
    </Route>
  )
}

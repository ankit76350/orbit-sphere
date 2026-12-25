import { Route } from 'react-router-dom'
import AppShell from './layout/AppShell.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Students from './pages/Students.jsx'
import { nav, bottomNav, base } from './nav.js'
import { school, user } from './data/mock.js'

/** Screens that exist. Anything in the menu but not here shows a "coming next" card. */
const built = {
  [base]: <Dashboard />,
  [`${base}/students`]: <Students />,
}

function SchoolShell() {
  return (
    <AppShell
      brand={{ name: school.name, sub: school.city }}
      nav={nav}
      bottomNav={bottomNav}
      user={user}
      context={school.academicYear}
      searchHint="Search a student, staff or class"
    />
  )
}

export function schoolRoutes() {
  return (
    <Route element={<SchoolShell />}>
      {[...nav, ...bottomNav].map((item) => (
        <Route key={item.to} path={item.to} element={built[item.to] ?? <ComingSoon label={item.label} hint={item.hint} />} />
      ))}
    </Route>
  )
}

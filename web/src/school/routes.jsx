import { useCallback, useEffect, useState } from 'react'
import { Provider, useDispatch, useSelector } from 'react-redux'
import { Navigate, Outlet, Route, useParams } from 'react-router-dom'
import AppShell from './layout/AppShell.jsx'
import SignOutDialog from './components/SignOutDialog.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Profile from './pages/Profile.jsx'
import SchoolSetup from './pages/SchoolSetup.jsx'
import Students from './pages/Students.jsx'
import SchoolAccess from './pages/SchoolAccess.jsx'
import { store } from './redux/store.js'
import { checkMe, selectAuthStatus, selectMe, signOut } from './redux/auth/authSlice.js'
import { useKeepSignedIn } from './lib/keepSignedIn.js'
import { nav, bottomNav, base, schoolBase, schoolPath } from './nav.js'
import { school as mockSchool } from './data/mock.js'

/** Screens that exist, by the part of the URL after /school/{schoolId}. Anything else shows a "coming next" card. */
const built = {
  '': <Dashboard />,
  students: <Students />,
  access: <SchoolAccess />,
  profile: <Profile />,
}

/**
 * URLs:
 *   /school                 no id: sends you to your school, or to setup when you have none
 *   /school/setup           the owner's first screen, before a school exists
 *   /school/{schoolId}/...  the school's pages; the id is the school's MongoDB id. 'setup' is
 *                           never an id, and the router prefers the fixed word anyway
 *
 * Every one needs a sign-in (the cookie), or it sends you to the public /sign-in.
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
  const me = useSelector(selectMe)
  useEffect(() => {
    if (status === 'unknown') dispatch(checkMe())
  }, [dispatch, status])

  // Keeps the cookies fresh while they are here; if a renewal is refused, asks again who they are.
  const askAgain = useCallback(() => dispatch(checkMe()), [dispatch])
  useKeepSignedIn(Boolean(me), askAgain)
  return children
}

/** Waits for /auth/me, then either shows the page or sends the person where they belong. */
function SignedIn({ needsSetup = false, children }) {
  const me = useSelector(selectMe)
  const status = useSelector(selectAuthStatus)

  if (status !== 'ready') {
    return <div className="grid min-h-full place-items-center text-sm text-gray-400">Checking who you are…</div>
  }
  if (!me) return <Navigate to="/sign-in" replace />
  // A platform user with no school runs the platform; there is no school for them to set up.
  if (me.platformUser && me.needsSchoolSetup) return <Navigate to="/platform" replace />
  if (me.needsSchoolSetup && !needsSetup) return <Navigate to={`${base}/setup`} replace />
  if (!me.needsSchoolSetup && needsSetup) return <Navigate to={base} replace />
  return children
}

/** /school with no id: the open membership's school, else the first one. */
function MySchool() {
  const me = useSelector(selectMe)
  const membership = me.current ?? me.memberships?.[0]
  if (!membership) return <NoSchool />
  return <Navigate to={schoolBase(membership.schoolId)} replace />
}

function NoSchool() {
  const dispatch = useDispatch()
  const [askingOut, setAskingOut] = useState(false)
  return (
    <div className="rounded-2xl border border-gray-200 bg-white mx-auto mt-16 flex max-w-md flex-col items-center px-8 py-12 text-center">
      <h2 className="text-lg font-semibold">You are not in any school</h2>
      <p className="mt-1 text-sm text-gray-600">Ask your school to add you, then sign in again.</p>
      <button onClick={() => setAskingOut(true)} className="mt-5 text-sm font-medium text-orange-700 hover:underline">Sign out</button>
      {askingOut && <SignOutDialog onCancel={() => setAskingOut(false)} onConfirm={() => { setAskingOut(false); dispatch(signOut()) }} />}
    </div>
  )
}

/** What the top bar calls the person: the membership's kind, in plain words. */
const roleWords = { STAFF: 'Staff', GUARDIAN: 'Parent' }

function SchoolShell() {
  const me = useSelector(selectMe)
  const { schoolId } = useParams()

  // The id in the URL must be one of this person's schools; otherwise send them to their own.
  const membership = me.memberships?.find((m) => m.schoolId === schoolId)
  if (!membership) return <Navigate to={base} replace />

  const withId = (items) => items.map((item) => ({ ...item, to: schoolPath(schoolId, item.path) }))
  const initials = me.fullName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <AppShell
      brand={{ name: membership.schoolName, sub: 'School' }}
      nav={withId(nav)}
      bottomNav={withId(bottomNav)}
      user={{ name: me.fullName, role: membership.accountOwner ? 'Owner' : (roleWords[membership.personType] ?? 'Member'), initials }}
      context={mockSchool.academicYear}
      searchHint="Search a student, staff or class"
    />
  )
}

export function schoolRoutes() {
  return (
    <Route element={<SchoolArea />}>
      <Route path={base} element={<SignedIn><MySchool /></SignedIn>} />
      <Route path={`${base}/setup`} element={<SignedIn needsSetup><SchoolSetup /></SignedIn>} />
      <Route path={`${base}/:schoolId`} element={<SignedIn><SchoolShell /></SignedIn>}>
        {[...nav, ...bottomNav].map((item) => (
          <Route
            key={item.path}
            index={item.path === ''}
            path={item.path || undefined}
            element={built[item.path] ?? <ComingSoon label={item.label} hint={item.hint} />}
          />
        ))}
      </Route>
    </Route>
  )
}

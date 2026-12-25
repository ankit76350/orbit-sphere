import { Routes, Route, Navigate } from 'react-router-dom'
import { publicRoutes } from './public/routes.jsx'
import { platformRoutes } from './platform/routes.jsx'
import { schoolRoutes } from './school/routes.jsx'
import { parentRoutes } from './parent/routes.jsx'

/**
 * Four areas, four folders, one app:
 *   /             public: marketing, sign in, sign up   (backend: /auth/**)
 *   /platform/**  our team, running every school         (backend: /platform/**)
 *   /school/**    a school's staff                        (backend: /schools/current/**)
 *   /parent/**    a parent, seeing only their own children (backend: to be built)
 *
 * Once sign-in is wired, a signed-in person is sent to the area their account belongs to.
 */
export default function App() {
  return (
    <Routes>
      {publicRoutes()}
      {platformRoutes()}
      {schoolRoutes()}
      {parentRoutes()}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

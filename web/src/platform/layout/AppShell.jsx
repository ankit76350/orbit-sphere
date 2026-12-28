import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Bell, Search, ChevronDown, Orbit, LogOut, KeyRound } from 'lucide-react'
import SignOutDialog from '../components/SignOutDialog.jsx'

/**
 * The frame every area shares: sidebar on the left, top bar across the top, the page in the middle.
 * Each area (platform, school, parent) passes in its own brand line, menu and signed-in user.
 *
 * brand:      { name, sub }            what the top of the sidebar says
 * nav:        [{ to, label, icon, hint }]   main menu
 * bottomNav:  same shape, pinned to the bottom
 * user:       { name, role, initials }
 * context:    optional text for the switcher pill in the top bar (e.g. academic year)
 * searchHint: placeholder for the search box, or null to hide it
 * onSignOut:  optional; shows the sign-out button
 * onChangePassword: optional; shows the change-password button
 */
export default function AppShell({ brand, nav, bottomNav = [], user, context, searchHint, onSignOut, onChangePassword }) {
  const { pathname } = useLocation()
  const all = [...nav, ...bottomNav]
  const current = all.find((n) => n.to === pathname) ?? all.find((n) => pathname.startsWith(n.to + '/')) ?? nav[0]

  return (
    <div className="flex h-full">
      <Sidebar brand={brand} nav={nav} bottomNav={bottomNav} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={current.label} hint={current.hint} user={user} context={context} searchHint={searchHint} onSignOut={onSignOut} onChangePassword={onChangePassword} />
        <main className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
          <div className="mx-auto max-w-[1280px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

function Sidebar({ brand, nav, bottomNav }) {
  return (
    <aside className="hidden w-[248px] shrink-0 flex-col border-r border-gray-200 bg-white lg:flex">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <div className="grid size-9 place-items-center rounded-xl bg-orange-600 text-white">
          <Orbit size={20} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold leading-tight">{brand.name}</div>
          <div className="truncate text-xs text-gray-400">{brand.sub}</div>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 px-3 pt-2">
        {nav.map((item) => <SideLink key={item.to} {...item} />)}
      </nav>

      {bottomNav.length > 0 && (
        <div className="flex flex-col gap-0.5 border-t border-gray-200 px-3 py-3">
          {bottomNav.map((item) => <SideLink key={item.to} {...item} />)}
        </div>
      )}
    </aside>
  )
}

function SideLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors ${
          isActive ? 'bg-orange-50 text-orange-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
        }`
      }
    >
      <Icon size={19} strokeWidth={2} />
      {label}
    </NavLink>
  )
}

function Topbar({ title, hint, user, context, searchHint, onSignOut, onChangePassword }) {
  const [askingOut, setAskingOut] = useState(false)
  return (
    <header className="flex h-[68px] shrink-0 items-center gap-4 border-b border-gray-200 bg-white px-6 lg:px-8">
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-semibold leading-tight">{title}</h1>
        <p className="truncate text-xs text-gray-400">{hint}</p>
      </div>

      {searchHint && (
        <label className="hidden items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-400 md:flex md:w-[280px]">
          <Search size={16} />
          <input className="w-full bg-transparent text-gray-900 outline-none placeholder:text-gray-400" placeholder={searchHint} />
        </label>
      )}

      {context && (
        <button className="hidden items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 sm:flex">
          {context}
          <ChevronDown size={14} />
        </button>
      )}

      <button className="relative grid size-10 place-items-center rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50" aria-label="Notifications">
        <Bell size={18} />
        <span className="absolute top-2 right-2 size-2 rounded-full bg-red-500" />
      </button>

      <div className="flex items-center gap-2.5">
        <div className="grid size-9 place-items-center rounded-full bg-gray-50 text-sm font-semibold text-gray-600">
          {user.initials}
        </div>
        <div className="hidden leading-tight md:block">
          <div className="text-sm font-medium">{user.name}</div>
          <div className="text-xs text-gray-400">{user.role}</div>
        </div>
      </div>

      {onChangePassword && (
        <button onClick={onChangePassword} className="grid size-10 place-items-center rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50" aria-label="Change password" title="Change password">
          <KeyRound size={18} />
        </button>
      )}
      {onSignOut && (
        <button onClick={() => setAskingOut(true)} className="grid size-10 place-items-center rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50" aria-label="Sign out" title="Sign out">
          <LogOut size={18} />
        </button>
      )}
      {askingOut && <SignOutDialog onCancel={() => setAskingOut(false)} onConfirm={() => { setAskingOut(false); onSignOut() }} />}
    </header>
  )
}

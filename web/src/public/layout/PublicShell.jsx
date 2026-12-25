import { Link, Outlet } from 'react-router-dom'
import { Orbit } from 'lucide-react'
import { links } from '../nav.js'

/** Top bar and footer for the public pages. No sidebar: nobody is signed in here. */
export default function PublicShell() {
  return (
    <div className="flex min-h-full flex-col bg-white">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-6 px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-orange-600 text-white"><Orbit size={18} /></span>
            <span className="text-[15px] font-semibold">Orbit Sphere</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-gray-600 md:flex">
            {links.map((l) => <a key={l.to} href={l.to} className="hover:text-gray-900">{l.label}</a>)}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/sign-in" className="rounded-xl px-3.5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900">Sign in</Link>
            <Link to="/sign-up" className="rounded-xl bg-orange-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-orange-700">Get started</Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer id="contact" className="border-t border-gray-200">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-gray-600">
          <div className="flex items-center gap-2">
            <Orbit size={16} />
            <span>Orbit Sphere · School management, made simple</span>
          </div>
          <div className="flex gap-6">
            <a href="mailto:hello@orbitsphere.example" className="hover:text-gray-900">hello@orbitsphere.example</a>
            <a href="#" className="hover:text-gray-900">Privacy</a>
            <a href="#" className="hover:text-gray-900">Terms</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

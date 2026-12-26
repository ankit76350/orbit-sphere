import { Link } from 'react-router-dom'
import { Orbit } from 'lucide-react'

/** The centred white card both sign-in and sign-up sit in. */
export function AuthCard({ title, sub, children, footer }) {
  return (
    <div className="mx-auto flex max-w-[420px] flex-col items-center px-6 py-16">
      <Link to="/" className="grid size-11 place-items-center rounded-xl bg-orange-600 text-white"><Orbit size={22} /></Link>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-center text-sm text-gray-600">{sub}</p>
      <div className="rounded-2xl border border-gray-200 bg-white mt-6 w-full p-6">{children}</div>
      <p className="mt-5 text-sm text-gray-600">{footer}</p>
    </div>
  )
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error
        ? <span className="text-xs text-red-700">{error}</span>
        : hint && <span className="text-xs text-gray-400">{hint}</span>}
    </label>
  )
}

/** Everything an input needs except its width, so a row of two can size each one. */
export const inputBase =
  'rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-600 focus:ring-2 focus:ring-orange-100 autofill:shadow-[inset_0_0_0_1000px_#fff]'

export const inputClass = `${inputBase} w-full`

export const submitClass =
  'mt-2 w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-700'

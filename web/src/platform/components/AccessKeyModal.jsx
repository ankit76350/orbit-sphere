import { useState } from 'react'
import { KeyRound, Orbit } from 'lucide-react'

/**
 * The box asking for the access key, shown before the platform login form. Nothing behind it is
 * drawn until the key is right. The key is VITE_PLATFORM_ACCESS_KEY in web/.env, read at build time.
 */
export default function AccessKeyModal({ onUnlock }) {
  const [key, setKey] = useState('')
  const [wrong, setWrong] = useState(false)

  function submit(e) {
    e.preventDefault()
    if (key.trim() === import.meta.env.VITE_PLATFORM_ACCESS_KEY) {
      onUnlock(key.trim())
    } else {
      setWrong(true)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/40 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-orange-600 text-white"><Orbit size={20} /></span>
          <div>
            <h2 className="text-lg font-semibold">Platform access</h2>
            <p className="text-sm text-gray-600">Enter the access key to continue.</p>
          </div>
        </div>

        <label className="mt-5 flex flex-col gap-1.5">
          <span className="text-sm font-medium">Access key</span>
          <div className="flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2.5 focus-within:border-orange-600 focus-within:ring-2 focus-within:ring-orange-100">
            <KeyRound size={16} className="text-gray-400" />
            <input
              className="w-full bg-transparent text-sm outline-none placeholder:text-gray-400"
              type="password"
              value={key}
              onChange={(e) => { setKey(e.target.value); setWrong(false) }}
              placeholder="Paste the key"
              autoFocus
            />
          </div>
          {wrong && <span className="text-xs text-red-700">That key is wrong. Check it and try again.</span>}
        </label>

        <button type="submit" className="mt-5 w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-700">
          Continue
        </button>
        <p className="mt-3 text-center text-xs text-gray-400">This area is for the Orbit Sphere team only.</p>
      </form>
    </div>
  )
}

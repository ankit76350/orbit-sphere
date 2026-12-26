import { useEffect } from 'react'
import { LogOut } from 'lucide-react'

/**
 * "Sign out?" asked before the session is ended, so a slip of the mouse does not log anybody out.
 * Escape, the dark backdrop and Cancel all keep them signed in.
 */
export default function SignOutDialog({ onConfirm, onCancel }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/40 px-4" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby="sign-out-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gray-50 text-gray-600"><LogOut size={18} /></span>
          <div>
            <h2 id="sign-out-title" className="text-lg font-semibold">Sign out?</h2>
            <p className="text-sm text-gray-600">You will need to sign in again to continue.</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="button" onClick={onConfirm} autoFocus className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700">Sign out</button>
        </div>
      </div>
    </div>
  )
}

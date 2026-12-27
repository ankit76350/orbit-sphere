import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { UserMinus, X } from 'lucide-react'
import { submitClass } from './form.jsx'
import { removeUser, resetAct, selectUsersAct } from '../redux/users/usersSlice.js'

/**
 * Stop somebody being a platform user (identity #21). Their account stays: they can still sign
 * in and use any school they belong to, they just cannot open the platform pages from their next
 * request. The last active platform user cannot be removed, and the backend says so if it is
 * tried. Removing yourself is allowed when another active one is left; the page signs you out.
 */
export default function RemoveUserDialog({ user, self, onClose, onDone }) {
  const dispatch = useDispatch()
  const { busy, error, done } = useSelector(selectUsersAct)

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { if (done) onDone() }, [done, onDone])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="remove-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600"><UserMinus size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="remove-title" className="text-lg font-semibold">{self ? 'Remove yourself from the platform' : `Remove ${user.fullName} from the platform`}</h2>
            <p className="text-sm text-gray-600">
              {self
                ? 'Your account stays and you keep any school you belong to, but these pages close for you straight away and you are signed out.'
                : `${user.emailAddress}. The account stays and they keep any school they belong to. They cannot open these pages from their next request, and they get an email saying so.`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        {error && <p className="mt-5 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Keep them</button>
          <button type="button" disabled={busy} onClick={() => dispatch(removeUser({ id: user.userAccountDocsId }))} className={submitClass}>{busy ? 'Removing…' : 'Remove'}</button>
        </div>
      </div>
    </div>
  )
}

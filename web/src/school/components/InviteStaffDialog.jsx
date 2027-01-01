import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { MailCheck, Search, UserPlus, X } from 'lucide-react'
import { Field, inputClass, submitClass } from './form.jsx'
import { inviteStaff, loadStaffMenu, resetAct, selectAct, selectStaffMenu } from '../redux/access/accessSlice.js'

/**
 * Invite a staff member to use the school (identity #12). Pick one of the school's staff, tick
 * the roles they will have, and a 6-digit code that works for 7 days goes to the email on their
 * staff record. They accept it on the public "Accept invite" page. Somebody still invited can be
 * sent a new code from here too, and their roles are replaced.
 *
 * The third column says, before anything is sent, how the code will reach the person: by email,
 * or shown here once when they have no email. The answer is shown in the box before it closes.
 */
// The six roles every school starts with, in the backend's order (core: DefaultRoles).
export const roles = [
  ['SCHOOL_ADMIN', 'School administrator', 'Everything, for the whole school. The only role that can invite people and change roles.'],
  ['PRINCIPAL', 'Principal', 'Sees everything, runs the academic side, approves what others raise.'],
  ['TEACHER', 'Teacher', 'Their own classes: attendance, homework and marks.'],
  ['ACCOUNTANT', 'Accountant', 'Fees, payroll and vendor bills.'],
  ['FRONT_OFFICE', 'Front office', 'Reception: inquiries, admissions, visitors, certificates.'],
  ['GUARDIAN', 'Parent or guardian', 'Their own child only.'],
]

const SEARCH_WAIT = 400

export default function InviteStaffDialog({ onClose }) {
  const dispatch = useDispatch()
  const { busy, error, fieldErrors, done, answer } = useSelector(selectAct)
  const menu = useSelector(selectStaffMenu)
  const [search, setSearch] = useState('')
  const [asked, setAsked] = useState('')
  const [picked, setPicked] = useState(null)
  const [roleKeys, setRoleKeys] = useState(['TEACHER'])

  useEffect(() => { dispatch(resetAct()) }, [dispatch])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // The staff are asked by name after a pause in typing; the same search is kept and not asked twice.
  useEffect(() => {
    const term = search.trim()
    const wait = setTimeout(() => { setAsked(term); dispatch(loadStaffMenu(term)) }, term === asked ? 0 : SEARCH_WAIT)
    return () => clearTimeout(wait)
  }, [dispatch, search]) // eslint-disable-line react-hooks/exhaustive-deps

  const staff = menu.kept[asked]?.data ?? null
  const loadingStaff = menu.loading !== null && !staff
  const ready = picked && roleKeys.length > 0

  const toggleRole = (key) => setRoleKeys((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]))

  function submit(e) {
    e.preventDefault()
    dispatch(inviteStaff({ staffId: picked.staffDocsId, roleKeys }))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-900/40 px-4 py-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="invite-staff-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">{done ? <MailCheck size={18} /> : <UserPlus size={18} />}</span>
          <div className="min-w-0 flex-1">
            <h2 id="invite-staff-title" className="text-lg font-semibold">
              {done ? (answer.sentAgain ? `${answer.fullName} has a new code` : `${answer.fullName} is invited`) : 'Invite a staff member'}
            </h2>
            <p className="text-sm text-gray-600">A login for one of your staff, with the roles they will have here. A code goes to the email on their staff record, and they accept it on the sign-in page.</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-900" aria-label="Close"><X size={18} /></button>
        </div>

        {done ? (
          <div className="mt-5 flex flex-col gap-4">
            <p className="rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-700">
              {answer.hadLoginAlready ? 'They already have an Orbit Sphere login, so they accept with their own password. ' : 'They choose their password when they accept. '}
              {answer.nextStep}
            </p>
            {answer.inviteCode && (
              <div className="rounded-xl border border-gray-200 px-5 py-4 text-center">
                <div className="text-xs text-gray-400">Their code, shown only this once</div>
                <div className="mt-1 font-mono text-3xl font-semibold tracking-[0.3em] text-gray-900">{answer.inviteCode}</div>
              </div>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className={`${submitClass} w-auto`}>Done</button>
            </div>
          </div>
        ) : (
          <form className="mt-5 flex flex-col gap-4" onSubmit={submit} noValidate>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Staff member" hint="From your staff list. Type a name to find one." error={fieldErrors.staffId}>
                <div className="flex flex-col gap-2">
                  <span className="relative block">
                    <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input className={`${inputClass} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name" autoFocus />
                  </span>
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200">
                    {menu.error && !staff ? (
                      <p className="px-3 py-3 text-xs text-red-700">{menu.error}</p>
                    ) : loadingStaff ? (
                      <p className="px-3 py-3 text-xs text-gray-400">Loading the staff…</p>
                    ) : !staff?.length ? (
                      <p className="px-3 py-3 text-xs text-gray-400">{asked ? `Nobody on the staff is called "${asked}".` : 'No staff yet. Add them on the Staff page first.'}</p>
                    ) : staff.map((s) => {
                      const on = picked?.staffDocsId === s.staffDocsId
                      return (
                        <button type="button" key={s.staffDocsId} onClick={() => setPicked(s)}
                          className={`flex w-full flex-col items-start border-b border-gray-200 px-3 py-2 text-left last:border-b-0 ${on ? 'bg-orange-50' : 'hover:bg-gray-50'}`}>
                          <span className={`text-sm ${on ? 'font-medium text-orange-700' : 'text-gray-900'}`}>{s.fullName}</span>
                          <span className="text-xs text-gray-400">{s.emailAddress ?? s.phoneNumber ?? s.employeeNo}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </Field>

              <Field label="Roles" hint="What they may do here. More than one is fine." error={fieldErrors.roleKeys}>
                <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
                  {roles.map(([key, name, what]) => (
                    <label key={key} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 ${roleKeys.includes(key) ? 'border-orange-600 bg-orange-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                      <input type="checkbox" className="mt-0.5 accent-orange-600" checked={roleKeys.includes(key)} onChange={() => toggleRole(key)} />
                      <span>
                        <span className="block text-sm font-medium">{name}</span>
                        <span className="block text-xs text-gray-400">{what}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </Field>

              <Field label="How they get in" hint="Decided by the email and phone on their staff record.">
                <div className="rounded-xl bg-gray-50 px-3.5 py-3 text-sm text-gray-700">
                  {!picked ? (
                    <span className="text-gray-400">Pick a staff member first.</span>
                  ) : picked.emailAddress ? (
                    <>A 6-digit code goes to <span className="font-medium">{picked.emailAddress}</span>. It works for 7 days. They open <span className="font-medium">Accept invite</span> on the sign-in page, enter the code, and choose a password. If they already have an Orbit Sphere login, they use their own password instead.</>
                  ) : picked.phoneNumber ? (
                    <>No email on their staff record, so the code is <span className="font-medium">shown to you once</span> and you give it to them yourself. They accept with their phone number <span className="font-medium">{picked.phoneNumber}</span>, the code and a password.</>
                  ) : (
                    <>No email or phone on their staff record, so they would have nothing to sign in with. Add one on the Staff page first.</>
                  )}
                </div>
              </Field>
            </div>

            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={busy || !ready} className={`${submitClass} w-auto`}>{busy ? 'Sending…' : 'Send the invite'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

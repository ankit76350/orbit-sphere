import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import { inputClass } from '../components/form.jsx'
import InviteStaffDialog, { roles } from '../components/InviteStaffDialog.jsx'
import { num, shortDate } from '../lib/format.js'
import { selectMe } from '../redux/auth/authSlice.js'
import { loadMemberships, selectList, selectPage, setFilters } from '../redux/access/accessSlice.js'

/**
 * People who can use the school (identity #15): everybody with a login here, or invited to one,
 * the newest first. Each row is read from two collections and laid out that way: the membership
 * first (what they are in this school: kind, roles, status, when), then the login it belongs to
 * (who they are: name, email, phone, whether the login itself is active). Filtered by status,
 * role and kind of person in the database; every page is kept, so turning back asks nothing.
 *
 * Only a school administrator may see this. Anybody else gets a note and no call is made. From
 * here an administrator invites a staff member (identity #12); the invite goes to the email on the
 * staff record and the person accepts it on the public Accept invite page.
 */
const roleName = Object.fromEntries(roles.map(([key, name]) => [key, name]))
const kinds = [['STAFF', 'Staff'], ['GUARDIAN', 'Parent'], ['STUDENT', 'Student']]
const kindLabel = Object.fromEntries(kinds)
const statuses = [['INVITED', 'Invited', 'info'], ['ACTIVE', 'Active', 'good'], ['SUSPENDED', 'Suspended', 'bad'], ['ENDED', 'Ended', 'neutral']]
const statusLabel = Object.fromEntries(statuses.map(([code, label]) => [code, label]))
const statusTone = Object.fromEntries(statuses.map(([code, , tone]) => [code, tone]))
const loginStatuses = {
  ACTIVE: ['Active', 'good'],
  INVITED: ['Not accepted yet', 'info'],
  PENDING_VERIFICATION: ['Not verified yet', 'warn'],
  SUSPENDED: ['Suspended', 'bad'],
  DISABLED: ['Disabled', 'neutral'],
}

export default function SchoolAccess() {
  const dispatch = useDispatch()
  const me = useSelector(selectMe)
  const { schoolId } = useParams()
  const list = useSelector(selectList)
  const page = useSelector(selectPage)
  const [inviting, setInviting] = useState(false)
  const close = useCallback(() => setInviting(false), [])

  const membership = me.memberships?.find((m) => m.schoolId === schoolId)
  const admin = Boolean(membership?.roleKeys?.includes('SCHOOL_ADMIN'))
  const { filters } = list
  const loading = list.status === 'loading'
  const set = (key) => (e) => dispatch(setFilters({ [key]: e.target.value }))

  useEffect(() => {
    if (admin) dispatch(loadMemberships())
  }, [dispatch, admin, filters])

  if (!admin) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
          <span className="grid size-10 place-items-center rounded-xl bg-gray-50 text-gray-600"><ShieldCheck size={18} /></span>
          <p className="text-sm text-gray-600">Only a school administrator can see who can use the school. Ask one of them if somebody needs a login.</p>
        </div>
      </Card>
    )
  }

  const rows = page?.content ?? []
  const total = page?.totalElements ?? 0
  const first = total === 0 ? 0 : page.page * page.size + 1
  const last = total === 0 ? 0 : Math.min(total, (page.page + 1) * page.size)
  const filtered = filters.status || filters.roleKey || filters.personType
  const isMe = (r) => r.userAccountDocsId === me.userAccountDocsId

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${inputClass} w-auto`} value={filters.status} onChange={set('status')} aria-label="Status">
          <option value="">Any status</option>
          {statuses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.roleKey} onChange={set('roleKey')} aria-label="Role">
          <option value="">Any role</option>
          {roles.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filters.personType} onChange={set('personType')} aria-label="Kind of person">
          <option value="">Staff, parents and students</option>
          {kinds.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          {filtered && <Button variant="ghost" onClick={() => dispatch(setFilters({ status: '', roleKey: '', personType: '' }))}>Clear</Button>}
          <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
            onClick={() => dispatch(loadMemberships({ force: true }))}>Refresh</Button>
          <Button icon={UserPlus} onClick={() => setInviting(true)} title="A login for one of your staff, with their roles">Invite a staff member</Button>
        </div>
      </div>

      <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {list.status === 'failed' && !page ? (
          <Card>
            <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
              <p className="text-sm text-red-700">{list.error}</p>
              <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadMemberships({ force: true }))}>Try again</Button>
            </div>
          </Card>
        ) : !page ? (
          <p className="py-16 text-center text-sm text-gray-400">Loading who can use the school…</p>
        ) : rows.length === 0 ? (
          <Card>
            <p className="px-8 py-12 text-center text-sm text-gray-600">{filtered ? 'Nobody matches these filters.' : 'Nobody has a login here yet.'}</p>
          </Card>
        ) : (
          <Card title="People who can use the school" action={<span className="text-sm text-gray-600">{num(total)} {total === 1 ? 'person' : 'people'}</span>}>
            <Table
              keyField="schoolMembershipDocsId"
              rows={rows}
              groups={[{ label: 'In this school', span: 6 }, { label: 'Their login', span: 4 }]}
              columns={[
                { key: 'personType', label: 'Who', render: (r) => (
                  <div>
                    <div className="font-medium">{kindLabel[r.personType] ?? r.personType}</div>
                    {isMe(r) ? <div className="text-xs text-orange-700">You</div>
                      : r.accountOwner ? <div className="text-xs text-gray-400">Set up the school</div> : null}
                  </div>
                ) },
                { key: 'roleKeys', label: 'Roles', render: (r) => (r.roleKeys ?? []).map((k) => roleName[k] ?? k).join(', ') || <span className="text-gray-400">—</span> },
                { key: 'status', label: 'Status', render: (r) => <Chip tone={statusTone[r.status] ?? 'neutral'}>{statusLabel[r.status] ?? r.status}</Chip> },
                { key: 'invitedAt', label: 'Invited', render: (r) => shortDate(r.invitedAt) },
                { key: 'joinedAt', label: 'Joined', render: (r) => shortDate(r.joinedAt) },
                { key: 'lastUsedAt', label: 'Last opened the school', render: (r) => shortDate(r.lastUsedAt) },
                { key: 'fullName', label: 'Name', render: (r) => r.fullName ?? <span className="text-gray-400">Login removed</span> },
                { key: 'contact', label: 'Email and phone', render: (r) => (
                  <div>
                    <div>{r.emailAddress ?? <span className="text-gray-400">No email</span>}</div>
                    {r.phoneNumber && <div className="text-xs text-gray-400 tabular-nums">{r.phoneCountryCode} {r.phoneNumber}</div>}
                  </div>
                ) },
                { key: 'loginStatus', label: 'Login', render: (r) => {
                  if (!r.loginStatus) return <span className="text-gray-400">—</span>
                  const [label, tone] = loginStatuses[r.loginStatus] ?? [r.loginStatus, 'neutral']
                  return <Chip tone={tone}>{label}</Chip>
                } },
                { key: 'lastLoginAt', label: 'Last sign-in', render: (r) => shortDate(r.lastLoginAt) },
              ]}
            />
            <footer className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-sm text-gray-600">
              <span>Showing {num(first)}–{num(last)} of {num(total)}</span>
              <div className="flex gap-2">
                <Button variant="secondary" icon={ChevronLeft} disabled={!page.hasPrevious} className="disabled:opacity-40"
                  onClick={() => dispatch(setFilters({ page: filters.page - 1 }))}>Previous</Button>
                <Button variant="secondary" disabled={!page.hasNext} className="disabled:opacity-40"
                  onClick={() => dispatch(setFilters({ page: filters.page + 1 }))}>Next <ChevronRight size={16} /></Button>
              </div>
            </footer>
          </Card>
        )}
      </div>

      {inviting && <InviteStaffDialog onClose={close} />}
    </div>
  )
}

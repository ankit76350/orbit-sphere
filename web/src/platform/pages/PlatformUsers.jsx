import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { RefreshCw, Send, UserMinus, UserPlus } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import AddUserDialog from '../components/AddUserDialog.jsx'
import ReinviteUserDialog from '../components/ReinviteUserDialog.jsx'
import RemoveUserDialog from '../components/RemoveUserDialog.jsx'
import { num, shortDate } from '../lib/format.js'
import { selectMe, signOut } from '../redux/auth/authSlice.js'
import { loadUsers, selectUsers, selectUsersError, selectUsersStatus } from '../redux/users/usersSlice.js'

/**
 * Every platform user (identity #20): our own team, the people who can sign in here. The oldest
 * first, as the API answers, so the first row is whoever set the platform up. One collection, so
 * one table: name, email, status, since when, and who added them, the last looked up by id in the
 * same list rather than asked for.
 *
 * A new platform user is added from the top of the page (identity #19) and joins the end of the
 * list. Each row can have its invite sent again (identity #22) while it is still unverified, and can be
 * removed from the platform (identity #21) unless it is the last active one. A button that cannot
 * be used is greyed out and says why.
 */
const statuses = {
  ACTIVE: ['Active', 'good'],
  INVITED: ['Invited', 'info'],
  PENDING_VERIFICATION: ['Not verified yet', 'warn'],
  SUSPENDED: ['Suspended', 'bad'],
  DISABLED: ['Disabled', 'neutral'],
}

export default function PlatformUsers() {
  const dispatch = useDispatch()
  const users = useSelector(selectUsers)
  const status = useSelector(selectUsersStatus)
  const error = useSelector(selectUsersError)
  const me = useSelector(selectMe)
  const loading = status === 'loading'
  const [box, setBox] = useState(null) // { kind: 'add' | 'reinvite' | 'remove', user }
  const close = useCallback(() => setBox(null), [])

  useEffect(() => { dispatch(loadUsers()) }, [dispatch])

  const rows = users ?? []
  const nameOf = Object.fromEntries(rows.map((u) => [u.userAccountDocsId, u.fullName]))
  const activeCount = rows.filter((u) => u.status === 'ACTIVE').length
  const isMe = (u) => me?.userAccountDocsId === u.userAccountDocsId

  const reinviteWhy = (u) => (u.status === 'PENDING_VERIFICATION' ? null : 'Only for someone who has not verified yet. A verified person uses forgot password instead.')
  const removeWhy = (u) => (u.status === 'ACTIVE' && activeCount < 2 ? 'The last active platform user cannot be removed.' : null)

  // Removing yourself closes these pages from the next request, so the page signs you out itself.
  const removed = useCallback(() => {
    const self = box?.user && isMe(box.user)
    setBox(null)
    if (self) dispatch(signOut())
  }, [box, dispatch]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold tracking-tight">Platform users</h2>
        <div className="flex gap-2">
          <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
            onClick={() => dispatch(loadUsers({ force: true }))}>Refresh</Button>
          <Button icon={UserPlus} disabled={!users} className="disabled:opacity-40" title={users ? 'A new account that can open these pages' : 'Wait for the list first'}
            onClick={() => setBox({ kind: 'add' })}>Add a platform user</Button>
        </div>
      </div>

      <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {status === 'failed' && !users ? (
          <Card>
            <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
              <p className="text-sm text-red-700">{error}</p>
              <Button variant="secondary" icon={RefreshCw} onClick={() => dispatch(loadUsers({ force: true }))}>Try again</Button>
            </div>
          </Card>
        ) : !users ? (
          <p className="py-16 text-center text-sm text-gray-400">Loading the platform users…</p>
        ) : (
          <Card title="Our team" action={<span className="text-sm text-gray-600">{num(rows.length)} {rows.length === 1 ? 'person' : 'people'}</span>}>
            <Table
              keyField="userAccountDocsId"
              rows={rows}
              columns={[
                { key: 'fullName', label: 'Name', render: (r) => (
                  <div>
                    <div className="font-medium">{r.fullName}</div>
                    {isMe(r) && <div className="text-xs text-orange-700">You</div>}
                  </div>
                ) },
                { key: 'emailAddress', label: 'Email', render: (r) => r.emailAddress },
                { key: 'status', label: 'Status', render: (r) => {
                  const [label, tone] = statuses[r.status] ?? [r.status, 'neutral']
                  return <Chip tone={tone}>{label}</Chip>
                } },
                { key: 'platformUserSince', label: 'Platform user since', render: (r) => shortDate(r.platformUserSince) },
                { key: 'addedBy', label: 'Added by', render: (r) => (
                  r.platformUserAddedByDocsId
                    ? (nameOf[r.platformUserAddedByDocsId] ?? <span className="text-gray-400">Someone no longer on the team</span>)
                    : <span className="text-gray-400">Set up by hand</span>
                ) },
                { key: 'actions', label: '', align: 'right', render: (r) => (
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" icon={Send} disabled={Boolean(reinviteWhy(r))} className="disabled:opacity-40"
                      title={reinviteWhy(r) ?? 'Send a new password and code by email'}
                      onClick={() => setBox({ kind: 'reinvite', user: r })}>Send the invite again</Button>
                    <Button variant="secondary" icon={UserMinus} disabled={Boolean(removeWhy(r))} className="disabled:opacity-40"
                      title={removeWhy(r) ?? 'Take away platform access; the account stays'}
                      onClick={() => setBox({ kind: 'remove', user: r })}>Remove</Button>
                  </div>
                ) },
              ]}
            />
          </Card>
        )}
      </div>

      {box?.kind === 'add' && <AddUserDialog onClose={close} />}
      {box?.kind === 'reinvite' && <ReinviteUserDialog user={box.user} onClose={close} />}
      {box?.kind === 'remove' && <RemoveUserDialog user={box.user} self={isMe(box.user)} onClose={close} onDone={removed} />}
    </div>
  )
}

import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { RefreshCw } from 'lucide-react'
import { Button, Card, Chip, Table } from '../components/ui.jsx'
import { num, shortDate } from '../lib/format.js'
import { selectMe } from '../redux/auth/authSlice.js'
import { loadUsers, selectUsers, selectUsersError, selectUsersStatus } from '../redux/users/usersSlice.js'

/**
 * Every platform user (identity #20): our own team, the people who can sign in here. The oldest
 * first, as the API answers, so the first row is whoever set the platform up. One collection, so
 * one table: name, email, status, since when, and who added them, the last looked up by id in the
 * same list rather than asked for.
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

  useEffect(() => { dispatch(loadUsers()) }, [dispatch])

  const rows = users ?? []
  const nameOf = Object.fromEntries(rows.map((u) => [u.userAccountDocsId, u.fullName]))

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold tracking-tight">Platform users</h2>
        <Button variant="secondary" icon={RefreshCw} disabled={loading} className="disabled:opacity-40"
          onClick={() => dispatch(loadUsers({ force: true }))}>Refresh</Button>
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
                    {me?.userAccountDocsId === r.userAccountDocsId && <div className="text-xs text-orange-700">You</div>}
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
              ]}
            />
          </Card>
        )}
      </div>
    </div>
  )
}

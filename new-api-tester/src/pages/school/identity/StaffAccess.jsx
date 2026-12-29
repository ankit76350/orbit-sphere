import { useState } from 'react'
import { useApi } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Button, Card, Field, Input } from '../../../components/ui/Kit.jsx'

/**
 * School / Identity: who can use this school. #12 invites a staff member; #13 to #17 are planned.
 *
 * Needs a school admin signed in, with their school open: sign in on Global / Identity with the
 * account that set up the school. Nothing is disabled, so the 400, 401 and 403 can be tried too.
 */
const PLANNED = [
  ['#13', 'POST /auth/accept-invite', 'The staff person accepts the invite with the code.'],
  ['#14', 'POST /schools/current/memberships/{membershipId}/password-code', 'A reset code for somebody with no email, shown once to the admin.'],
  ['#15', 'GET /schools/current/memberships', 'Who can use this school, with their roles and status.'],
  ['#16', 'POST /schools/current/memberships/{membershipId}/suspend · resume · end', 'Stop, restart or finish somebody\'s use of this school.'],
  ['#17', 'POST /auth/switch-school', 'Open another of my schools.'],
]

export default function StaffAccess() {
  return (
    <div className="page stack">
      <div className="page-head">
        <h1 className="page-title">Staff access</h1>
        <p className="muted">Who can use this school. Sign in on Global / Identity as the school's admin first.</p>
      </div>

      <InviteStaff />

      <Card title="Planned" description="Nothing here calls the backend yet.">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Endpoint</th>
                <th>What it is for</th>
              </tr>
            </thead>
            <tbody>
              {PLANNED.map(([number, endpoint, purpose]) => (
                <tr key={number}>
                  <td>{number}</td>
                  <td className="mono">{endpoint}</td>
                  <td>{purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------ #12 invite a staff member */

/**
 * Invite a staff member. Pick them from the staff list (or paste an id), type the roles, send. The
 * email and phone come from their staff record. Sending again for somebody still invited sends a
 * new code and replaces the roles; within a minute it is refused with 429.
 */
function InviteStaff() {
  const { call } = useApi()
  const [staffDocsId, setStaffDocsId] = useState('')
  const [roleKeys, setRoleKeys] = useState('TEACHER')
  const [staffRows, setStaffRows] = useState(null)
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(false)

  const loadStaff = async () => {
    setLoading(true)
    const result = await call('list-staff', { label: 'List staff, to pick one to invite', query: { size: 100 } })
    setLoading(false)
    setStaffRows(result.ok ? result.bodyJson?.content || [] : [])
    if (!result.ok) {
      setAnswer({ ok: false, title: result.bodyJson?.code || 'No answer', sections: [['Refusal', result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?']] })
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    const keys = roleKeys.split(',').map((key) => key.trim()).filter(Boolean)
    const result = await call('invite-staff', {
      label: 'Invite a staff member',
      pathParams: { staffId: staffDocsId.trim() },
      body: { roleKeys: keys },
    })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    if (!result.ok) {
      setAnswer({ ok: false, title: result.bodyJson?.code || 'No answer', sections: [['Refusal', result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?']] })
      return
    }
    const b = result.bodyJson
    // One section per collection the answer comes from: staff, then the login, the membership, the code.
    setAnswer({
      ok: true,
      title: b.sentAgain ? `Invite sent again · ${b.fullName}` : `Invited · ${b.fullName}`,
      sections: [
        ['Staff member', `${b.fullName}\nstaffDocsId ${b.staffDocsId}`],
        ['Login', `userAccountDocsId ${b.userAccountDocsId}\n${b.hadLoginAlready ? 'They already had an Orbit Sphere login: they accept with their own password.' : 'A new login, INVITED, with no password yet: they choose one when they accept.'}`],
        ['Membership in this school', `schoolMembershipDocsId ${b.schoolMembershipDocsId}\nStatus ${b.status}\nRoles ${b.roleKeys.join(', ')}`],
        ['Invite code', `Works until ${new Date(b.inviteExpiresAt).toLocaleString()}\nEmailed: ${b.emailed ? 'yes' : 'no'}${b.inviteCode ? `\nThe code (shown only this once): ${b.inviteCode}` : ''}\n\n${b.nextStep}`],
      ],
    })
  }

  return (
    <Card
      title="Invite a staff member"
      description="Their email and phone come from the staff record. A 6-digit code that works for 7 days goes to their email."
      action={<EndpointTag id="invite-staff" name="Invite a staff member" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Staff id" required hint="Pick from the list below, or paste a staffDocsId." error={errors.staffId}>
            <Input value={staffDocsId} onChange={(event) => setStaffDocsId(event.target.value)} />
          </Field>
          <Field label="Roles" required hint="Role keys, with commas between: SCHOOL_ADMIN, TEACHER, GUARDIAN." error={errors.roleKeys}>
            <Input value={roleKeys} error={errors.roleKeys} onChange={(event) => setRoleKeys(event.target.value)} />
          </Field>
        </div>

        {staffRows ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>staffDocsId</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {staffRows.length === 0 ? (
                  <tr><td colSpan={5} className="muted">No staff in this school.</td></tr>
                ) : staffRows.map((row) => (
                  <tr key={row.staffDocsId}>
                    <td>{row.fullName}</td>
                    <td>{row.emailAddress || '—'}</td>
                    <td>{row.phoneNumber || '—'}</td>
                    <td className="mono">{row.staffDocsId}</td>
                    <td><Button type="button" onClick={() => setStaffDocsId(row.staffDocsId)}>Use</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {answer ? (
          <div className="resp" role="status">
            <div className="resp-head">
              <span className="resp-status" data-ok={answer.ok}>{answer.title}</span>
            </div>
            {answer.sections.map(([heading, text]) => (
              <div key={heading}>
                <p className="muted">{heading}</p>
                <pre className="resp-body">{text}</pre>
              </div>
            ))}
          </div>
        ) : null}

        <div className="toolbar">
          <Button type="button" busy={loading} onClick={loadStaff}>Load staff list</Button>
          <EndpointTag id="list-staff" name="List staff" />
          <span className="toolbar-spacer" />
          <Button look="primary" type="submit" busy={sending}>Send invite</Button>
        </div>
      </form>
    </Card>
  )
}

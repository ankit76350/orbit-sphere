import { useState } from 'react'
import { useApi } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Button, Card, Field, Input } from '../../../components/ui/Kit.jsx'
import Select from '../../../components/ui/Select.jsx'

/**
 * School / Identity: who can use this school. #12 invites a staff member, #13 accepts the invite,
 * #15 lists who can use the school, #16 suspends, resumes or ends access; #14 and #17 are planned.
 *
 * Needs a school admin signed in, with their school open: sign in on Global / Identity with the
 * account that set up the school. Nothing is disabled, so the 400, 401 and 403 can be tried too.
 */
const PLANNED = [
  ['#14', 'POST /schools/current/memberships/{membershipId}/password-code', 'A reset code for somebody with no email, shown once to the admin.'],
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

      <AcceptInvite />

      <Memberships />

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

/* ------------------------------------------------------------ #13 accept an invite */

/**
 * Accept an invite, as the invited staff member. Needs no sign-in: it signs this browser in as them,
 * with the school open, so the admin's cookies are replaced. Sign in as the admin again afterwards
 * to carry on inviting.
 */
const EMPTY_ACCEPT = { login: '', code: '', password: '' }

function AcceptInvite() {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY_ACCEPT)
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
    const result = await call('accept-invite', { label: 'Accept an invite', body })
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
    const open = b.current
    setForm(EMPTY_ACCEPT)
    // One section per collection the answer comes from: the login, then the membership now open.
    setAnswer({
      ok: true,
      title: `Joined · ${b.fullName}`,
      sections: [
        ['Login', `${b.fullName}\n${b.emailAddress || '(no email)'}\nuserAccountDocsId ${b.userAccountDocsId}`],
        ['Membership now open', open
          ? `${open.schoolName} (${open.subdomain})\nStatus ${open.status}\nRoles ${(open.roleKeys || []).join(', ')}\nschoolMembershipDocsId ${open.schoolMembershipDocsId}`
          : '(none)'],
        ['This browser', 'Signed in as this staff member, with the school open. Choose it in the School picker at the top to use the school pages as them.'],
      ],
    })
  }

  return (
    <Card
      title="Accept an invite"
      description="As the invited person: the email or phone the school invited, the code, and a password. This signs this browser in as them."
      action={<EndpointTag id="accept-invite" name="Accept an invite" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Email or phone" required hint="The one on their staff record." error={errors.login}>
            <Input value={form.login} error={errors.login} onChange={set('login')} />
          </Field>
          <Field label="Code" required hint="The 6 digits from the invite. In the server log while email is off." error={errors.code}>
            <Input value={form.code} error={errors.code} onChange={set('code')} inputMode="numeric" />
          </Field>
          <Field label="Password" required hint="A new one for a new login; their own if they already had one." error={errors.password}>
            <Input type="password" value={form.password} error={errors.password} onChange={set('password')} autoComplete="new-password" />
          </Field>
        </div>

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
          <span className="toolbar-spacer" />
          <Button look="primary" type="submit" busy={sending}>Accept invite</Button>
        </div>
      </form>
    </Card>
  )
}

/* ------------------------------------------------------------ #15 who can use this school */

/**
 * Who can use this school, and who is invited. Loads when Load is pressed, with the filters chosen.
 * The table shows the membership columns first, then the login's: the two collections a row is read
 * from.
 */
const STATUS_OPTIONS = ['', 'INVITED', 'ACTIVE', 'SUSPENDED', 'ENDED']
const PERSON_OPTIONS = ['', 'STAFF', 'GUARDIAN', 'STUDENT']

function Memberships() {
  const { call } = useApi()
  const [filters, setFilters] = useState({ status: '', roleKey: '', personType: '', page: '0', size: '20' })
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [reason, setReason] = useState('')
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState(null)
  const [actionAnswer, setActionAnswer] = useState(null)

  const setFilter = (key, value) => setFilters({ ...filters, [key]: value })
  const when = (value) => (value ? new Date(value).toLocaleString() : '—')

  const load = async () => {
    setLoading(true)
    const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
    const answer = await call('list-memberships', { label: 'Who can use this school', query })
    setLoading(false)
    setResult(answer.ok
      ? { ok: true, page: answer.bodyJson }
      : { ok: false, code: answer.bodyJson?.code || 'No answer', message: answer.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?' })
  }

  const rows = result?.ok ? result.page.content || [] : []

  // #16. Every button is always pressable, so each refusal (wrong status, owner, yourself, no reason)
  // can be tried. A success patches the row in place rather than loading the list again.
  const ACTIONS = { suspend: 'suspend-membership', resume: 'resume-membership', end: 'end-membership' }
  const change = async (row, verb) => {
    setActionAnswer(null)
    setBusy(`${verb}-${row.schoolMembershipDocsId}`)
    // The row's own version unless one is typed: typing an older one is how 409 is reached on purpose.
    const body = { version: version.trim() === '' ? row.version : Number(version), ...(reason.trim() ? { reason } : {}) }
    const answer = await call(ACTIONS[verb], {
      label: `${verb[0].toUpperCase()}${verb.slice(1)} ${row.fullName || 'membership'}`,
      pathParams: { membershipId: row.schoolMembershipDocsId },
      body,
    })
    setBusy(null)
    if (answer.ok) {
      const next = answer.bodyJson
      setResult((current) => ({ ...current, page: { ...current.page,
        content: current.page.content.map((one) => (one.schoolMembershipDocsId === next.schoolMembershipDocsId ? next : one)) } }))
      setActionAnswer({ ok: true, title: `${next.fullName} is now ${next.status}`, text: next.statusReason ? `Reason: ${next.statusReason}` : 'No reason kept.' })
    } else {
      setActionAnswer({ ok: false, title: answer.bodyJson?.code || 'No answer', text: answer.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?' })
    }
  }

  return (
    <Card
      title="Who can use this school"
      description="Every membership of the open school, the newest first, each with its login. Only a school admin may look."
      action={<EndpointTag id="list-memberships" name="Who can use this school" look="primary" />}
    >
      <div className="stack">
        <div className="field-grid">
          <Field label="Status" hint="Empty: every status.">
            <Select label="Status" value={filters.status} onChange={(value) => setFilter('status', value)}
              options={STATUS_OPTIONS.map((one) => ({ value: one, label: one || 'any status' }))} />
          </Field>
          <Field label="Role" hint="Only people holding this role key, such as TEACHER.">
            <Input value={filters.roleKey} onChange={(event) => setFilter('roleKey', event.target.value)} />
          </Field>
          <Field label="Kind of person" hint="Only STAFF can be invited so far.">
            <Select label="Kind of person" value={filters.personType} onChange={(value) => setFilter('personType', value)}
              options={PERSON_OPTIONS.map((one) => ({ value: one, label: one || 'any kind' }))} />
          </Field>
          <Field label="Page" hint="From 0.">
            <Input value={filters.page} onChange={(event) => setFilter('page', event.target.value)} inputMode="numeric" />
          </Field>
          <Field label="Rows on a page" hint="1 to 100. Over 100 is refused, so that refusal can be tried.">
            <Input value={filters.size} onChange={(event) => setFilter('size', event.target.value)} inputMode="numeric" />
          </Field>
        </div>

        {result && !result.ok ? (
          <div className="resp" role="status">
            <div className="resp-head"><span className="resp-status" data-ok={false}>{result.code}</span></div>
            <pre className="resp-body">{result.message}</pre>
          </div>
        ) : null}

        {result?.ok ? (
          <>
            <div className="field-grid">
              <Field label="Reason, for Suspend and End" hint="Required to suspend or end; optional to resume. Leave it empty to see REASON_REQUIRED.">
                <Input value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
              <Field label="Version to send" hint="Empty sends each row's own version (shown as v in the table). Type an older number to see CONCURRENT_MODIFICATION.">
                <Input value={version} onChange={(event) => setVersion(event.target.value)} inputMode="numeric" />
              </Field>
            </div>
            <div className="toolbar">
              <EndpointTag id="suspend-membership" name="Suspend" />
              <EndpointTag id="resume-membership" name="Resume" />
              <EndpointTag id="end-membership" name="End" />
            </div>
            {actionAnswer ? (
              <div className="resp" role="status">
                <div className="resp-head"><span className="resp-status" data-ok={actionAnswer.ok}>{actionAnswer.title}</span></div>
                <pre className="resp-body">{actionAnswer.text}</pre>
              </div>
            ) : null}
            <p className="muted">
              {result.page.totalElements} in all · page {Number(filters.page || 0) + 1} of {Math.max(result.page.totalPages || 1, 1)}
            </p>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th colSpan={7}>Membership in this school</th>
                    <th colSpan={4}>Login</th>
                    <th />
                  </tr>
                  <tr>
                    <th>Status</th>
                    <th>Roles</th>
                    <th>Kind</th>
                    <th>Invited</th>
                    <th>Joined</th>
                    <th>Last opened this school</th>
                    <th>schoolMembershipDocsId · version</th>
                    <th>Name</th>
                    <th>Email · phone</th>
                    <th>Login status</th>
                    <th>Last sign-in</th>
                    <th>Change access</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={12} className="muted">Nobody matches.</td></tr>
                  ) : rows.map((row) => (
                    <tr key={row.schoolMembershipDocsId}>
                      <td>{row.status}{row.accountOwner ? ' · owner' : ''}</td>
                      <td>{(row.roleKeys || []).join(', ') || '—'}</td>
                      <td>{row.personType}</td>
                      <td>{when(row.invitedAt)}</td>
                      <td>{when(row.joinedAt)}</td>
                      <td>{when(row.lastUsedAt)}</td>
                      <td className="mono">{row.schoolMembershipDocsId} · v{row.version}</td>
                      <td>{row.fullName || '—'}</td>
                      <td>{row.emailAddress || '—'}{row.phoneNumber ? ` · ${row.phoneCountryCode || ''}${row.phoneNumber}` : ''}</td>
                      <td>{row.loginStatus || '—'}</td>
                      <td>{when(row.lastLoginAt)}</td>
                      <td>
                        <div className="toolbar">
                          {['suspend', 'resume', 'end'].map((verb) => (
                            <Button key={verb} type="button" look={verb === 'end' ? 'danger' : undefined}
                              busy={busy === `${verb}-${row.schoolMembershipDocsId}`}
                              onClick={() => change(row, verb)}>
                              {verb[0].toUpperCase() + verb.slice(1)}
                            </Button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button look="primary" type="button" busy={loading} onClick={load}>{result ? 'Refresh' : 'Load'}</Button>
        </div>
      </div>
    </Card>
  )
}

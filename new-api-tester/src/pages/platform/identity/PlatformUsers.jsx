import { useState } from 'react'
import { useApi } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Button, Card, Field, Input } from '../../../components/ui/Kit.jsx'

/**
 * Platform / Identity: the platform users. #23 signs in to the platform with the access key, #18 asks
 * "am I one?", #19 adds one, #20 lists them, #22 sends an invite again and #21 removes one.
 *
 * Everything below the sign-in needs a platform user signed in: either #23 here, or Sign in (#4) on
 * Global / Identity with a platform account. Nothing is disabled, so the 401 and 403 can be tried too.
 */
const EMPTY_PLATFORM_USER = { fullName: '', emailAddress: '', password: '' }

export default function PlatformUsersPage() {
  return (
    <div className="page stack">
      <div className="page-head">
        <h1 className="page-title">Platform users</h1>
        <p className="muted">The people who run the platform. Sign in as one here, with the access key, or on Global / Identity.</p>
      </div>

      <PlatformSignIn />

      <AmIPlatformUser />

      <AddPlatformUser />

      <PlatformUsers />
    </div>
  )
}

/* ------------------------------------------------------------ #23 sign in to the platform */

/**
 * Sign in to the platform: the access key, then the same login and password as Sign in (#4), then
 * the account must be a platform user. Sets the same cookies as #4, so the cards below work after
 * it. The key box is filled with the development key; change it to see PLATFORM_KEY_INVALID.
 */
const EMPTY_PLATFORM_SIGN_IN = { login: '', password: '', accessKey: 'orbit-platform-dev-key' }

function PlatformSignIn() {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY_PLATFORM_SIGN_IN)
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
    const result = await call('platform-sign-in', { label: 'Sign in to the platform', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    if (result.ok) setForm({ ...EMPTY_PLATFORM_SIGN_IN, login: form.login })
    setAnswer({
      ok: result.ok,
      title: result.ok ? `Signed in · ${result.bodyJson.fullName}` : result.bodyJson?.code || 'No answer',
      text: result.ok
        ? `${result.bodyJson.emailAddress}\nA platform user since ${result.bodyJson.platformUserSince ? new Date(result.bodyJson.platformUserSince).toLocaleString() : '(no date)'}.\nThe idtoken and refreshtoken cookies are set: the Platform screens work for this browser.`
        : result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Sign in to the platform"
      description="The access key first, then the same login and password as Sign in, then the account must be a platform user. A school login gets NOT_PLATFORM_USER and no cookie."
      action={<EndpointTag id="platform-sign-in" name="Sign in to the platform" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Email or phone" required error={errors.login}>
            <Input value={form.login} error={errors.login} onChange={set('login')} autoComplete="username" />
          </Field>
          <Field label="Password" required error={errors.password}>
            <Input type="password" value={form.password} error={errors.password} onChange={set('password')} autoComplete="current-password" />
          </Field>
          <Field label="Access key" required hint="app.platform.access-key on the backend. Wrong: 403 PLATFORM_KEY_INVALID, before the login is looked up." error={errors.accessKey}>
            <Input value={form.accessKey} error={errors.accessKey} onChange={set('accessKey')} autoComplete="off" />
          </Field>
        </div>

        {answer ? (
          <div className="resp" role="status">
            <div className="resp-head">
              <span className="resp-status" data-ok={answer.ok}>{answer.title}</span>
            </div>
            <pre className="resp-body">{answer.text}</pre>
          </div>
        ) : null}

        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button look="primary" type="submit" busy={sending}>Sign in to the platform</Button>
        </div>
      </form>
    </Card>
  )
}

/* ---------------------------------------------------------- #18 am I a platform user? */

function AmIPlatformUser() {
  const { call } = useApi()
  const [answer, setAnswer] = useState(null)
  // #18's answer when it is a 200, kept whole and drawn as sections rather than as text.
  const [me, setMe] = useState(null)
  const [asking, setAsking] = useState(false)

  const ask = async () => {
    setAsking(true)
    const result = await call('platform-me', { label: 'Am I a platform user?' })
    setAsking(false)
    const body = result.bodyJson
    if (result.ok) {
      setAnswer(null)
      setMe(body)
    } else {
      setMe(null)
      setAnswer({ ok: false, title: body?.code || 'No answer', text: body?.message || 'Nothing came back. Is the backend running on 3456?' })
    }
  }

  // ONE SECTION PER COLLECTION, PARENT FIRST. #18 reads the session (auth_sessions) and the
  // account (user_accounts). The session carries nothing to show beyond having passed the
  // check, so its section says that; the account's fields follow.
  return (
    <Card
      title="Am I a platform user?"
      description="Whether this browser's sign-in can use the Platform screens."
      action={<EndpointTag id="platform-me" name="Am I a platform user?" look="primary" />}
    >
      <div className="stack">
        {answer ? (
          <div className="resp" role="status">
            <div className="resp-head">
              <span className="resp-status" data-ok={answer.ok}>{answer.title}</span>
            </div>
            <pre className="resp-body">{answer.text}</pre>
          </div>
        ) : null}

        {me ? (
          <div className="stack" role="status">
            <div>
              <h3 className="card-title">Session</h3>
              <p className="muted">
                The idtoken names an open session — the same check as <span className="mono">/auth/me</span>,
                and the platform guard passed it. The Platform screens work for this browser.
              </p>
            </div>
            <div>
              <h3 className="card-title">Account</h3>
              <dl className="dl">
                <div>
                  <span className="dl-term">Name</span>
                  <span className="dl-value">{me.fullName}</span>
                </div>
                <div>
                  <span className="dl-term">Email</span>
                  <span className="dl-value mono">{me.emailAddress}</span>
                </div>
                <div>
                  <span className="dl-term">Platform user since</span>
                  <span className="dl-value" data-empty={!me.platformUserSince}>
                    {me.platformUserSince ? new Date(me.platformUserSince).toLocaleString() : ''}
                  </span>
                </div>
                <div>
                  <span className="dl-term">Account id</span>
                  <span className="dl-value mono">{me.userAccountDocsId}</span>
                </div>
              </dl>
            </div>
          </div>
        ) : null}
        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button look="primary" onClick={ask} busy={asking}>Am I a platform user?</Button>
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------- #19 add a platform user */

/**
 * Add a new platform user. Their password and a 6-digit code are emailed; they verify with "Enter the
 * code", then must choose their own password. Never disabled, so the 401 and 403 can be tried too.
 */
function AddPlatformUser() {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY_PLATFORM_USER)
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
    const result = await call('add-platform-user', { label: 'Add a platform user', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    if (result.ok) setForm(EMPTY_PLATFORM_USER)
    setAnswer({
      ok: result.ok,
      title: result.ok ? 'Platform user added' : result.bodyJson?.code || 'No answer',
      text: result.ok
        ? `${result.bodyJson.fullName} (${result.bodyJson.emailAddress}) is ${result.bodyJson.status}.\n${result.bodyJson.nextStep}`
        : result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Add a platform user"
      description="Only a platform user can. Makes a new account: the password and a 6-digit code are emailed. They verify with Enter the code, then choose their own password."
      action={<EndpointTag id="add-platform-user" name="Add a platform user" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Full name" required error={errors.fullName}>
            <Input value={form.fullName} error={errors.fullName} onChange={set('fullName')} />
          </Field>
          <Field label="Their email" required hint="Must not have an account yet." error={errors.emailAddress}>
            <Input type="email" value={form.emailAddress} error={errors.emailAddress} onChange={set('emailAddress')} />
          </Field>
          <Field label="First password" required hint="Emailed to them. They must change it after signing in." error={errors.password}>
            <Input type="password" value={form.password} error={errors.password} onChange={set('password')} autoComplete="new-password" />
          </Field>
        </div>

        {answer ? (
          <div className="resp" role="status">
            <div className="resp-head">
              <span className="resp-status" data-ok={answer.ok}>{answer.title}</span>
            </div>
            <pre className="resp-body">{answer.text}</pre>
          </div>
        ) : null}

        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button look="primary" type="submit" busy={sending}>Add platform user</Button>
        </div>
      </form>
    </Card>
  )
}

/* ------------------------------------------------- #20 list and #21 remove platform users */

/**
 * Every platform user, with Reinvite and Remove on each. Reinvite emails a new password and code to
 * somebody who never verified; Remove takes away the platform user flag only, the account stays.
 * Nothing is disabled, so every refusal can be tried.
 */
function PlatformUsers() {
  const { call } = useApi()
  const [rows, setRows] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [passwordError, setPasswordError] = useState(null)
  const [answer, setAnswer] = useState(null)
  const [busy, setBusy] = useState(null)

  const load = async () => {
    setBusy('list')
    const result = await call('list-platform-users', { label: 'Platform users' })
    setBusy(null)
    if (result.ok) {
      setRows(result.bodyJson)
      return true
    }
    setRows(null)
    setAnswer({ ok: false, title: result.bodyJson?.code || 'No answer',
      text: result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?' })
    return false
  }

  const show = async () => {
    setAnswer(null)
    await load()
  }

  const reinvite = async (row) => {
    setAnswer(null)
    setPasswordError(null)
    setBusy(`reinvite-${row.userAccountDocsId}`)
    const result = await call('reinvite-platform-user', {
      label: 'Reinvite platform user',
      pathParams: { userAccountDocsId: row.userAccountDocsId },
      body: newPassword === '' ? {} : { password: newPassword },
    })
    setBusy(null)
    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors?.password) {
      setPasswordError([].concat(fieldErrors.password)[0])
      return
    }
    if (result.ok) setNewPassword('')
    setAnswer({
      ok: result.ok,
      title: result.ok ? 'Invite sent again' : result.bodyJson?.code || 'No answer',
      text: result.ok
        ? result.bodyJson.nextStep
        : result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  const remove = async (row) => {
    setAnswer(null)
    setBusy(row.userAccountDocsId)
    const result = await call('remove-platform-user', {
      label: 'Remove platform user',
      pathParams: { userAccountDocsId: row.userAccountDocsId },
    })
    setBusy(null)
    setAnswer({
      ok: result.ok,
      title: result.ok ? 'Removed' : result.bodyJson?.code || 'No answer',
      text: result.ok
        ? `${row.fullName} is no longer a platform user. Their account stays; they can still sign in.`
        : result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?',
    })
    if (result.ok) await load()
  }

  return (
    <Card
      title="Platform users"
      description="Everybody who can use the platform pages. Remove takes away the platform user only; the account stays."
      action={<><EndpointTag id="list-platform-users" name="Platform users" /> <EndpointTag id="reinvite-platform-user" name="Reinvite" /> <EndpointTag id="remove-platform-user" name="Remove platform user" /></>}
    >
      <div className="stack">
        <Field label="New password, for Reinvite" hint="Only for somebody still PENDING_VERIFICATION. Emailed to them with a new code; the old ones stop working." error={passwordError}>
          <Input type="password" value={newPassword} error={passwordError} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
        </Field>

        {rows ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Since</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.userAccountDocsId}>
                    <td>{row.fullName}</td>
                    <td className="mono">{row.emailAddress}</td>
                    <td>{row.status}</td>
                    <td className="muted">
                      {row.platformUserSince ? new Date(row.platformUserSince).toLocaleString() : '—'}
                    </td>
                    <td>
                      <Button busy={busy === `reinvite-${row.userAccountDocsId}`} onClick={() => reinvite(row)}>Reinvite</Button>{' '}
                      <Button busy={busy === row.userAccountDocsId} onClick={() => remove(row)}>Remove</Button>
                    </td>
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
            <pre className="resp-body">{answer.text}</pre>
          </div>
        ) : null}

        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button look="primary" busy={busy === 'list'} onClick={show}>Show platform users</Button>
        </div>
      </div>
    </Card>
  )
}


import { useEffect, useState } from 'react'
import { useApi } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Button, Card, Field, Input } from '../../../components/ui/Kit.jsx'

/**
 * Identity / Sign up. Endpoint #1 — a school owner makes their own login — and #2, entering the
 * emailed code, which finishes it and signs them in — #4, signing in again later — #5, who is
 * signed in now — #6, signing out — #7, staying signed in — and #8, setting up the school.
 *
 * No school is needed, which is why it is on the platform side: at this point there is none.
 *
 * The button is never blocked. Every refusal has to be reachable from here, so an empty form can be
 * sent and the server's own answer is shown.
 */
const EMPTY = { fullName: '', emailAddress: '', phoneCountryCode: '+91', phoneNumber: '', password: '' }
const EMPTY_CODE = { emailAddress: '', code: '', password: '' }
const EMPTY_SIGN_IN = { login: '', password: '' }
const EMPTY_RESET = { login: '', code: '', newPassword: '' }
const EMPTY_CHANGE = { currentPassword: '', newPassword: '' }
const EMPTY_PLATFORM_USER = { fullName: '', emailAddress: '', password: '' }

export default function SignUp() {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)
  const [codeEmail, setCodeEmail] = useState('')
  // Who is signed in, so Set up your school can fill in their email and phone.
  const [signedInAs, setSignedInAs] = useState(null)

  // Asked once when the screen opens, for a login signed in earlier. A refusal just means nobody is.
  useEffect(() => {
    call('who-am-i', { label: 'Who am I (to fill the setup form)' })
      .then((result) => { if (result.ok) setSignedInAs(result.bodyJson) })
  }, [call])

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    // An empty box is left out, so "no phone" is sent as no phone and not as "". The country code
    // goes only with a number.
    const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
    if (!body.phoneNumber) delete body.phoneCountryCode
    const result = await call('sign-up', { label: 'Sign up', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    // The email is carried down to "Enter the code", which is the next thing anybody does.
    if (result.ok) setCodeEmail(form.emailAddress)
    setAnswer({
      ok: result.ok,
      title: result.ok ? result.bodyJson?.status : result.bodyJson?.code || 'No answer',
      text: result.ok
        ? result.bodyJson?.nextStep
        : result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <div className="page stack">
      <div className="page-head">
        <h1 className="page-title">Sign up</h1>
        <p className="muted">A school owner makes their own login. The school is set up later.</p>
      </div>

      <Card title="Your details" action={<EndpointTag id="sign-up" name="Sign up" look="primary" />}>
        <form className="stack" onSubmit={submit} noValidate>
          <div className="field-grid">
            <Field label="Full name" required error={errors.fullName}>
              <Input value={form.fullName} error={errors.fullName} onChange={set('fullName')} autoComplete="name" />
            </Field>
            <Field label="Email" required hint="The 6-digit code goes here." error={errors.emailAddress}>
              <Input value={form.emailAddress} error={errors.emailAddress} onChange={set('emailAddress')} autoComplete="email" />
            </Field>
            <Field label="Country code" hint="With a phone. +91 for India." error={errors.phoneCountryCode}>
              <Input value={form.phoneCountryCode} error={errors.phoneCountryCode} onChange={set('phoneCountryCode')} autoComplete="tel-country-code" />
            </Field>
            <Field label="Phone" hint="Optional. Digits only, without the country code." error={errors.phoneNumber}>
              <Input value={form.phoneNumber} error={errors.phoneNumber} onChange={set('phoneNumber')} autoComplete="tel" />
            </Field>
            <Field label="Password" required hint="At least 8 characters." error={errors.password}>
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
            <Button look="primary" type="submit" busy={sending}>Sign up</Button>
          </div>
        </form>
      </Card>

      <EnterCode key={codeEmail} email={codeEmail} onSignedIn={setSignedInAs} />

      <SignIn onSignedIn={setSignedInAs} />

      <ResetPassword onSignedIn={setSignedInAs} />

      <SchoolSetup key={signedInAs?.userAccountDocsId || 'nobody'} signedInAs={signedInAs} />

      <WhoAmI />

      <ChangePassword />

      <AddPlatformUser />

      <PlatformUsers />
    </div>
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

/* ---------------------------------------------------------------- #11 change password */

/**
 * Change the password while signed in. This browser stays signed in; every other one is signed
 * out. Never disabled when nobody is signed in, so that refusal can be tried too.
 */
function ChangePassword() {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY_CHANGE)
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
    const result = await call('change-password', { label: 'Change password', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    if (result.ok) setForm(EMPTY_CHANGE)
    setAnswer({
      ok: result.ok,
      title: result.ok ? 'Password changed' : result.bodyJson?.code || 'No answer',
      text: result.ok
        ? 'This browser is still signed in. Every other device is signed out.'
        : result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Change password"
      description="While signed in. Signs out every other device; this one stays signed in."
      action={<EndpointTag id="change-password" name="Change password" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Current password" required hint="Five wrong ones lock sign-in for 15 minutes." error={errors.currentPassword}>
            <Input type="password" value={form.currentPassword} error={errors.currentPassword} onChange={set('currentPassword')} autoComplete="current-password" />
          </Field>
          <Field label="New password" required hint="The same rules as sign-up." error={errors.newPassword}>
            <Input type="password" value={form.newPassword} error={errors.newPassword} onChange={set('newPassword')} autoComplete="new-password" />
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
          <Button look="primary" type="submit" busy={sending}>Change password</Button>
        </div>
      </form>
    </Card>
  )
}

/* ----------------------------------------------------------------- #10 reset password */

/**
 * Choose a new password with the code from "Forgot password?". Every device is signed out, then
 * this one is signed in. Nothing is checked here first, so every refusal can be tried.
 */
function ResetPassword({ onSignedIn }) {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY_RESET)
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
    const result = await call('reset-password', { label: 'Reset password', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    const me = result.bodyJson
    if (result.ok) onSignedIn(me)
    setAnswer({
      ok: result.ok,
      title: result.ok ? `New password saved · ${me?.fullName}` : me?.code || 'No answer',
      text: result.ok
        ? `Every other device is signed out, and this one is signed in.${me?.current ? ` School open: ${me.current.schoolName || me.current.schoolId}` : ''}`
        : me?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Choose a new password"
      description="The code from Forgot password?, and a new password. Signs out every device."
      action={<EndpointTag id="reset-password" name="Reset password" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Email or phone" required error={errors.login}>
            <Input value={form.login} error={errors.login} onChange={set('login')} autoComplete="username" />
          </Field>
          <Field label="Code" required hint="In the backend log while email is switched off." error={errors.code}>
            <Input value={form.code} error={errors.code} onChange={set('code')} inputMode="numeric" autoComplete="one-time-code" />
          </Field>
          <Field label="New password" required hint="The same rules as sign-up." error={errors.newPassword}>
            <Input type="password" value={form.newPassword} error={errors.newPassword} onChange={set('newPassword')} autoComplete="new-password" />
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
          <Button look="primary" type="submit" busy={sending}>Save new password</Button>
        </div>
      </form>
    </Card>
  )
}

/* ------------------------------------------------------------------------ #4 sign in */

/**
 * Sign in with an email or phone, and a password. It sets the idtoken cookie, which replaces the one
 * the school picker made. With a school open, that cookie also works on the School screens.
 */
function SignIn({ onSignedIn }) {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY_SIGN_IN)
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  const [asking, setAsking] = useState(false)

  // #9. Sends whatever is in the login box, even a phone or nothing, so those refusals can be tried.
  const forgot = async () => {
    setErrors({})
    setAsking(true)
    const result = await call('forgot-password', {
      label: 'Forgot password',
      body: { emailAddress: form.login || undefined },
    })
    setAsking(false)
    const body = result.bodyJson
    setAnswer({
      ok: result.ok && body?.codeSent,
      title: result.ok ? (body.codeSent ? 'Reset code sent' : 'No code sent') : body?.code || 'No answer',
      text: result.ok
        ? `${body.nextStep}\nUse it in Choose a new password, below.`
        : body?.fieldErrors?.emailAddress?.[0] || body?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
    const result = await call('sign-in', { label: 'Sign in', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    const me = result.bodyJson
    if (result.ok) onSignedIn(me)
    setAnswer({
      ok: result.ok,
      title: result.ok ? `Signed in · ${me?.fullName}` : me?.code || 'No answer',
      text: result.ok
        ? (me?.current
          ? `School open: ${me.current.schoolName || me.current.schoolId}`
          : me?.needsSchoolSetup
            ? 'No school yet, so the app would show "Set up your school" next.'
            : 'No school could be opened: none of their schools is ACTIVE.')
        : me?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Sign in"
      description="An email or phone, and the password. Opens the school used most recently."
      action={<><EndpointTag id="sign-in" name="Sign in" look="primary" /> <EndpointTag id="forgot-password" name="Forgot password?" /></>}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Email or phone" required error={errors.login}>
            <Input value={form.login} error={errors.login} onChange={set('login')} autoComplete="username" />
          </Field>
          <Field label="Password" required hint="Five wrong ones lock sign-in for 15 minutes." error={errors.password}>
            <Input type="password" value={form.password} error={errors.password} onChange={set('password')} autoComplete="current-password" />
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
          <Button onClick={forgot} busy={asking}>Forgot password?</Button>
          <Button look="primary" type="submit" busy={sending}>Sign in</Button>
        </div>
      </form>
    </Card>
  )
}

/* ------------------------------------------------------------------- #8 school setup */

const EMPTY_SETUP = {
  schoolName: '', subdomain: '', defaultLocale: 'en-IN', defaultTimeZone: 'Asia/Kolkata', countryCode: 'IN',
  city: '', dateOfBirth: '', gender: 'FEMALE', phoneCountryCode: '+91', phoneNumber: '', emailAddress: '',
}

/**
 * A signed-in owner sets up their school. Needs the cookie from Enter the code or Sign in, and
 * sets a new one that carries the school.
 *
 * The school's account holder, email and phone, and the owner's Staff record, all come from the
 * signed-in login, so they are shown, not asked. "Your phone" is asked only when the login has none.
 * The card is remade when somebody else signs in, so it always shows that person's.
 */
function SchoolSetup({ signedInAs }) {
  const { call } = useApi()
  const [form, setForm] = useState({
    ...EMPTY_SETUP,
    phoneCountryCode: signedInAs?.phoneCountryCode || '+91',
    phoneNumber: signedInAs?.phoneNumber || '',
    emailAddress: signedInAs?.emailAddress || '',
  })
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })
  const orNothing = (value) => (value === '' ? undefined : value)

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    const body = {
      school: {
        schoolName: orNothing(form.schoolName), subdomain: orNothing(form.subdomain),
        defaultLocale: orNothing(form.defaultLocale), defaultTimeZone: orNothing(form.defaultTimeZone),
        countryCode: orNothing(form.countryCode), city: orNothing(form.city),
      },
      you: {
        dateOfBirth: orNothing(form.dateOfBirth), gender: orNothing(form.gender),
        phoneCountryCode: form.phoneNumber ? orNothing(form.phoneCountryCode) : undefined,
        phoneNumber: orNothing(form.phoneNumber), emailAddress: orNothing(form.emailAddress),
      },
    }
    const result = await call('school-setup', { label: 'Set up school', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      // "school.schoolName" -> "schoolName", so the error lands under its box.
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [
          field.split('.').pop(),
          [].concat(messages)[0],
        ]),
      ))
      return
    }
    const me = result.bodyJson
    setAnswer({
      ok: result.ok,
      title: result.ok ? `School set up · ${me?.current?.schoolName}` : me?.code || 'No answer',
      text: result.ok
        ? `${me.current.subdomain} · ${me.current.roleKeys.join(', ')}\nThe School screens now work for this school.`
        : me?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Set up your school"
      description={signedInAs
        ? `Signed in as ${signedInAs.fullName} · ${signedInAs.emailAddress}${signedInAs.phoneNumber ? ` · ${signedInAs.phoneCountryCode} ${signedInAs.phoneNumber}` : ''}. These become the school's account holder, email and phone, and your staff record.`
        : 'Nobody is signed in: use Enter the code or Sign in first. Makes the school, a free trial, and you as its admin.'}
      action={<EndpointTag id="school-setup" name="Set up school" look="primary" />}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="School name" required error={errors.schoolName}>
            <Input value={form.schoolName} error={errors.schoolName} onChange={set('schoolName')} />
          </Field>
          <Field label="Subdomain" required hint="Lower case, digits and hyphens." error={errors.subdomain}>
            <Input value={form.subdomain} error={errors.subdomain} onChange={set('subdomain')} />
          </Field>
          <Field label="Language" required error={errors.defaultLocale}>
            <Input value={form.defaultLocale} error={errors.defaultLocale} onChange={set('defaultLocale')} />
          </Field>
          <Field label="Time zone" required error={errors.defaultTimeZone}>
            <Input value={form.defaultTimeZone} error={errors.defaultTimeZone} onChange={set('defaultTimeZone')} />
          </Field>
          <Field label="Country" required error={errors.countryCode}>
            <Input value={form.countryCode} error={errors.countryCode} onChange={set('countryCode')} />
          </Field>
          <Field label="City" error={errors.city}>
            <Input value={form.city} error={errors.city} onChange={set('city')} />
          </Field>
          <Field label="Your date of birth" required hint="YYYY-MM-DD" error={errors.dateOfBirth}>
            <Input value={form.dateOfBirth} error={errors.dateOfBirth} onChange={set('dateOfBirth')} />
          </Field>
          <Field label="Your gender" required hint="MALE, FEMALE or OTHER" error={errors.gender}>
            <Input value={form.gender} error={errors.gender} onChange={set('gender')} />
          </Field>
          <Field label="Your email" hint={signedInAs?.emailAddress ? 'Your login has one, so this is not used.' : 'Your login has no email, so this is needed.'} error={errors.emailAddress}>
            <Input value={form.emailAddress} error={errors.emailAddress} onChange={set('emailAddress')} />
          </Field>
          <Field label="Your country code" hint="With your phone. +91 for India." error={errors.phoneCountryCode}>
            <Input value={form.phoneCountryCode} error={errors.phoneCountryCode} onChange={set('phoneCountryCode')} />
          </Field>
          <Field label="Your phone" hint={signedInAs?.phoneNumber ? 'Your login has one, so this is not used.' : 'Your login has no phone, so this is needed.'} error={errors.phoneNumber}>
            <Input value={form.phoneNumber} error={errors.phoneNumber} onChange={set('phoneNumber')} />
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
          <Button look="primary" type="submit" busy={sending}>Set up school</Button>
        </div>
      </form>
    </Card>
  )
}

/* ----------------------------------------------------------------------- #5 who am I */

/**
 * Who this browser is signed in as. It reads the idtoken cookie, so it answers NOT_SIGNED_IN after a
 * school is picked in the top bar: that cookie names a school but no account.
 */
function WhoAmI() {
  const { call } = useApi()
  const [answer, setAnswer] = useState(null)
  const [asking, setAsking] = useState(false)

  const signOut = async () => {
    setAsking(true)
    const result = await call('sign-out', { label: 'Sign out' })
    setAsking(false)
    setAnswer(result.ok
      ? { ok: true, title: 'Signed out', text: 'This browser\'s session is ended and both cookies are cleared.\nPick a school in the top bar again before using the School screens.' }
      : { ok: false, title: result.bodyJson?.code || 'No answer', text: result.bodyJson?.message || 'Nothing came back. Is the backend running on 3456?' })
  }

  const refresh = async () => {
    setAsking(true)
    const result = await call('refresh', { label: 'Stay signed in' })
    setAsking(false)
    const body = result.bodyJson
    setAnswer(result.ok
      ? { ok: true, title: 'Cookies swapped for new ones', text: `The new idtoken works until ${new Date(body.idTokenExpiresAt).toLocaleTimeString()}.\nThis sign-in now lasts until ${new Date(body.signInExpiresAt).toLocaleDateString()}, unless it is used again before then.` }
      : { ok: false, title: body?.code || 'No answer', text: body?.message || 'Nothing came back. Is the backend running on 3456?' })
  }

  // #18. Never disabled: a normal login asking is the 403 worth seeing.
  const askPlatform = async () => {
    setAsking(true)
    const result = await call('platform-me', { label: 'Am I a platform user?' })
    setAsking(false)
    const body = result.bodyJson
    setAnswer(result.ok
      ? { ok: true, title: `Platform user · ${body.fullName}`, text: `${body.emailAddress}\nA platform user since ${body.platformUserSince ? new Date(body.platformUserSince).toLocaleString() : '(no date)'}.\nThe Platform screens work for this browser.` }
      : { ok: false, title: body?.code || 'No answer', text: body?.message || 'Nothing came back. Is the backend running on 3456?' })
  }

  const ask = async () => {
    setAsking(true)
    const result = await call('who-am-i', { label: 'Who am I' })
    setAsking(false)
    const me = result.bodyJson
    if (!result.ok) {
      setAnswer({ ok: false, title: me?.code || 'No answer', text: me?.message || 'Nothing came back. Is the backend running on 3456?' })
      return
    }
    const schools = (me.memberships || [])
      .map((one) => `${one.schoolName || '(school not found)'} · ${one.personType} · ${one.roleKeys.join(', ') || 'no roles'} · ${one.status}`
        + (me.current?.schoolMembershipDocsId === one.schoolMembershipDocsId ? '  ← open now' : ''))
    setAnswer({
      ok: true,
      title: `${me.fullName} · ${me.status}`,
      text: `${me.emailAddress}${me.phoneNumber ? ` · ${me.phoneCountryCode} ${me.phoneNumber}` : ''}\n`
        + `Platform user: ${me.platformUser ? 'yes, the Platform screens work' : 'no'}\n\n`
        + (schools.length ? schools.join('\n') : 'No school yet: the app would show "Set up your school".'),
    })
  }

  return (
    <Card
      title="Who am I"
      description="Who this browser is signed in as, and every school they belong to. Sign out ends this browser's session."
      action={<><EndpointTag id="who-am-i" name="Who am I" /> <EndpointTag id="platform-me" name="Am I a platform user?" /> <EndpointTag id="refresh" name="Stay signed in" /> <EndpointTag id="sign-out" name="Sign out" /></>}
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
        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button onClick={signOut} busy={asking}>Sign out</Button>
          <Button onClick={refresh} busy={asking}>Stay signed in</Button>
          <Button onClick={askPlatform} busy={asking}>Am I a platform user?</Button>
          <Button onClick={ask} busy={asking}>Who am I</Button>
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ #2 enter the code */

/**
 * The 6 digits from the email, with the password. In development no email is sent: the code is in
 * the backend's log.
 *
 * It sets the idtoken cookie, which REPLACES the one the school picker made. The School screens then
 * answer TENANT_NOT_RESOLVED until a school is picked again, because a new owner has no school yet.
 */
function EnterCode({ email, onSignedIn }) {
  const { call } = useApi()
  const [form, setForm] = useState({ ...EMPTY_CODE, emailAddress: email })
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)
  const [resending, setResending] = useState(false)

  // #3. Never blocked: asking twice within a minute is a case worth trying, and the server answers
  // 429 with how long to wait.
  const resend = async () => {
    setResending(true)
    const result = await call('resend-code', {
      label: 'Send a new code',
      body: { emailAddress: form.emailAddress || undefined, purpose: 'VERIFY_EMAIL' },
    })
    setResending(false)
    const body = result.bodyJson
    setAnswer({
      ok: result.ok && body?.codeSent,
      title: result.ok ? (body.codeSent ? 'New code sent' : 'No code sent') : body?.code || 'No answer',
      text: result.ok ? body.nextStep : body?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
    const result = await call('verify-email', { label: 'Enter the code', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
    const me = result.bodyJson
    if (result.ok) onSignedIn(me)
    setAnswer({
      ok: result.ok,
      title: result.ok ? `Signed in · ${me?.status}` : me?.code || 'No answer',
      text: result.ok
        ? `${me?.fullName} (${me?.emailAddress})\n`
          + (me?.needsSchoolSetup ? 'No school yet, so the app would show "Set up your school" next.' : '')
        : me?.message || 'Nothing came back. Is the backend running on 3456?',
    })
  }

  return (
    <Card
      title="Enter the code"
      description="The 6 digits from the email. While email is switched off, they are in the backend log."
      action={<><EndpointTag id="verify-email" name="Enter the code" look="primary" /> <EndpointTag id="resend-code" name="Send a new code" /></>}
    >
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field-grid">
          <Field label="Email" required error={errors.emailAddress}>
            <Input value={form.emailAddress} error={errors.emailAddress} onChange={set('emailAddress')} autoComplete="email" />
          </Field>
          <Field label="Code" required hint="6 digits." error={errors.code}>
            <Input value={form.code} error={errors.code} onChange={set('code')} inputMode="numeric" autoComplete="one-time-code" />
          </Field>
          <Field label="Password" required hint="The one chosen at sign-up." error={errors.password}>
            <Input type="password" value={form.password} error={errors.password} onChange={set('password')} autoComplete="current-password" />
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
          <Button onClick={resend} busy={resending}>Send a new code</Button>
          <Button look="primary" type="submit" busy={sending}>Enter the code</Button>
        </div>
      </form>
    </Card>
  )
}

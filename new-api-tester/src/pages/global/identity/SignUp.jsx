import { useEffect, useState } from 'react'
import { useApi } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Button, Card, Field, Input } from '../../../components/ui/Kit.jsx'

/**
 * Identity / Sign up. Endpoint #1 — a school owner makes their own login — and #2, entering the
 * emailed code, which finishes it and signs them in — #4, signing in again later — #5, who is
 * signed in now — #6, signing out — #7, staying signed in — and #8, setting up the school.
 *
 * No school is needed, and it is neither platform nor school work: everybody signs in here, which
 * is why it is on the Global side. Platform users are managed under Platform / Identity.
 *
 * The button is never blocked. Every refusal has to be reachable from here, so an empty form can be
 * sent and the server's own answer is shown.
 */
const EMPTY = { fullName: '', emailAddress: '', phoneCountryCode: '+91', phoneNumber: '', password: '' }
const EMPTY_CODE = { emailAddress: '', code: '', password: '' }
const EMPTY_SIGN_IN = { login: '', password: '' }
const EMPTY_RESET = { login: '', code: '', newPassword: '' }
const EMPTY_CHANGE = { currentPassword: '', newPassword: '' }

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
    </div>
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
  // #5's answer when it is a 200, kept whole: it is drawn as sections below rather than as text.
  const [me, setMe] = useState(null)
  const [asking, setAsking] = useState(false)

  const signOut = async () => {
    setAsking(true)
    const result = await call('sign-out', { label: 'Sign out' })
    setAsking(false)
    if (result.ok) setMe(null)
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

  const ask = async () => {
    setAsking(true)
    const result = await call('who-am-i', { label: 'Who am I' })
    setAsking(false)
    const body = result.bodyJson
    if (!result.ok) {
      setMe(null)
      setAnswer({ ok: false, title: body?.code || 'No answer', text: body?.message || 'Nothing came back. Is the backend running on 3456?' })
      return
    }
    setAnswer(null)
    setMe(body)
  }

  // ONE SECTION PER COLLECTION, PARENT FIRST. #5 reads four collections and answers with one
  // object, so the answer is drawn as the SESSION (auth_sessions — which membership the cookie
  // has open), then the ACCOUNT (user_accounts), then the MEMBERSHIPS (school_memberships), each
  // row carrying the school it is of (schools) in its last columns.
  const open = me?.current ?? null
  const memberships = me?.memberships ?? []

  return (
    <Card
      title="Who am I"
      description="Who this browser is signed in as, and every school they belong to. Sign out ends this browser's session."
      action={<><EndpointTag id="who-am-i" name="Who am I" /> <EndpointTag id="refresh" name="Stay signed in" /> <EndpointTag id="sign-out" name="Sign out" /></>}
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
              <p className="muted">The sign-in the idtoken cookie names, and which school it has open.</p>
              <dl className="dl">
                <div>
                  <span className="dl-term">School open now</span>
                  <span className="dl-value">
                    {open
                      ? <>{open.schoolName || '(school not found)'} <span className="muted mono">{open.subdomain}</span></>
                      : <span className="muted">none — no membership is open on this session</span>}
                  </span>
                </div>
                <div>
                  <span className="dl-term">Open membership</span>
                  <span className="dl-value mono" data-empty={!open?.schoolMembershipDocsId}>
                    {open?.schoolMembershipDocsId}
                  </span>
                </div>
                <div>
                  <span className="dl-term">Needs school setup</span>
                  <span className="dl-value">
                    {me.needsSchoolSetup ? 'Yes — the app would show "Set up your school"' : 'No'}
                  </span>
                </div>
              </dl>
            </div>

            <div>
              <h3 className="card-title">Account</h3>
              <p className="muted">The login itself. One person, one login, however many schools.</p>
              <dl className="dl">
                <div>
                  <span className="dl-term">Name</span>
                  <span className="dl-value">{me.fullName}</span>
                </div>
                <div>
                  <span className="dl-term">Status</span>
                  <span className="dl-value">{me.status}</span>
                </div>
                <div>
                  <span className="dl-term">Email</span>
                  <span className="dl-value mono">{me.emailAddress}</span>
                </div>
                <div>
                  <span className="dl-term">Phone</span>
                  <span className="dl-value mono" data-empty={!me.phoneNumber}>
                    {me.phoneNumber ? `${me.phoneCountryCode ?? ''} ${me.phoneNumber}` : ''}
                  </span>
                </div>
                <div>
                  <span className="dl-term">Platform user</span>
                  <span className="dl-value">{me.platformUser ? 'Yes — the Platform screens work' : 'No'}</span>
                </div>
                <div>
                  <span className="dl-term">Must change password</span>
                  <span className="dl-value">{me.mustChangePassword ? 'Yes' : 'No'}</span>
                </div>
                <div>
                  <span className="dl-term">Account id</span>
                  <span className="dl-value mono">{me.userAccountDocsId}</span>
                </div>
              </dl>
            </div>

            <div>
              <h3 className="card-title">Memberships — {memberships.length}</h3>
              <p className="muted">
                One row per school this login belongs to. The membership&apos;s own columns first,
                then the school it is of.
              </p>
              {memberships.length === 0 ? (
                <p className="muted">No school yet: the app would show &quot;Set up your school&quot;.</p>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th colSpan={5}>Membership</th>
                        <th colSpan={3}>School</th>
                      </tr>
                      <tr>
                        <th>Person</th>
                        <th>Roles</th>
                        <th>Status</th>
                        <th>Owner</th>
                        <th>Membership id</th>
                        <th>Name</th>
                        <th>Subdomain</th>
                        <th>School id</th>
                      </tr>
                    </thead>
                    <tbody>
                      {memberships.map((one) => (
                        <tr key={one.schoolMembershipDocsId}
                          data-now={open?.schoolMembershipDocsId === one.schoolMembershipDocsId || undefined}>
                          <td>
                            {one.personType}
                            {open?.schoolMembershipDocsId === one.schoolMembershipDocsId
                              ? <> <span className="muted">← open now</span></> : null}
                          </td>
                          <td>{(one.roleKeys ?? []).join(', ') || <span className="muted">no roles</span>}</td>
                          <td>{one.status}</td>
                          <td>{one.accountOwner ? 'yes' : <span className="muted">—</span>}</td>
                          <td><span className="muted mono">{one.schoolMembershipDocsId}</span></td>
                          <td>{one.schoolName || <span className="muted">(school not found)</span>}</td>
                          <td><span className="mono">{one.subdomain}</span></td>
                          <td><span className="muted mono">{one.schoolId}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
        <div className="toolbar">
          <span className="toolbar-spacer" />
          <Button onClick={signOut} busy={asking}>Sign out</Button>
          <Button onClick={refresh} busy={asking}>Stay signed in</Button>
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

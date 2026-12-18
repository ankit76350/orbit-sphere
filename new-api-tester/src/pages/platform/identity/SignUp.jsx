import { useState } from 'react'
import { useApi } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Button, Card, Field, Input } from '../../../components/ui/Kit.jsx'

/**
 * Identity / Sign up. Endpoint #1 — a school owner makes their own login.
 *
 * No school is needed, which is why it is on the platform side: at this point there is none.
 *
 * The button is never blocked. Every refusal has to be reachable from here, so an empty form can be
 * sent and the server's own answer is shown.
 */
const EMPTY = { fullName: '', emailAddress: '', phoneNumber: '', password: '' }

export default function SignUp() {
  const { call } = useApi()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [answer, setAnswer] = useState(null)
  const [sending, setSending] = useState(false)

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  const submit = async (event) => {
    event.preventDefault()
    setErrors({})
    setAnswer(null)
    setSending(true)
    // An empty box is left out, so "no phone" is sent as no phone and not as "".
    const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
    const result = await call('sign-up', { label: 'Sign up', body })
    setSending(false)

    const fieldErrors = result.bodyJson?.fieldErrors
    if (fieldErrors) {
      setErrors(Object.fromEntries(
        Object.entries(fieldErrors).map(([field, messages]) => [field, [].concat(messages)[0]]),
      ))
      return
    }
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
            <Field label="Phone" hint="Optional. 10 digits, or the full number with + for another country." error={errors.phoneNumber}>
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
    </div>
  )
}

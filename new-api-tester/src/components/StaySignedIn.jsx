import { useEffect, useRef, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { useApi } from '../api/apiContext.js'
import EndpointTag from './EndpointTag.jsx'

/**
 * Stay signed in: POST /auth/refresh (identity #7), from the top bar, on every page.
 *
 * WHY IT IS IN THE TOP BAR. The idtoken cookie lasts 15 minutes. After that every endpoint answers
 * as if nobody were signed in, in the middle of whatever screen you are on. Going back to Global /
 * Identity to press Refresh loses your place, so the button sits here and works from any screen.
 *
 * Pressing it calls the API at once and opens a small box with the answer: until when the new
 * idtoken works, and until when the sign-in lasts. Nothing is called on its own, on a timer.
 */
export default function StaySignedIn() {
  const { call } = useApi()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState(null)
  const box = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    const onDown = (event) => { if (box.current && !box.current.contains(event.target)) setOpen(false) }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const refresh = async () => {
    setOpen(true)
    setBusy(true)
    const result = await call('refresh', { label: 'Stay signed in (top bar)' })
    setBusy(false)
    const b = result.bodyJson
    setAnswer(result.ok
      ? { ok: true, until: b?.idTokenExpiresAt ? new Date(b.idTokenExpiresAt) : null,
        signInUntil: b?.signInExpiresAt ? new Date(b.signInExpiresAt) : null }
      : { ok: false, code: b?.code || 'No answer', message: b?.message || 'Nothing came back. Is the backend running?' })
  }

  const shortTime = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

  return (
    <div className="picker" ref={box}>
      <button
        type="button"
        className="picker-trigger stay-signed-in"
        onClick={refresh}
        title="POST /auth/refresh: swaps both sign-in cookies for new ones. The idtoken lasts 15 minutes; press this when the API starts answering as if you were signed out."
      >
        <KeyRound size={13} className="picker-icon" aria-hidden="true" />
        <span className="picker-label">Sign-in</span>
        <span className={`picker-value${answer?.ok ? '' : ' is-empty'}`}>
          {busy ? 'refreshing…' : answer?.ok && answer.until ? `until ${shortTime(answer.until)}` : 'stay signed in'}
        </span>
      </button>

      {open ? (
        <div className="picker-pop" role="status" aria-label="Stay signed in">
          <div className="picker-list">
            {busy ? (
              <p className="picker-note">Asking the API for new cookies…</p>
            ) : answer?.ok ? (
              <p className="picker-note">
                Still signed in. The new idtoken works until {answer.until ? answer.until.toLocaleString() : '(not given)'}
                {answer.signInUntil ? `, and the sign-in lasts until ${answer.signInUntil.toLocaleString()}` : ''}.
              </p>
            ) : answer ? (
              <p className="picker-note">
                <strong>{answer.code}</strong>: {answer.message} Sign in again on Global / Identity.
              </p>
            ) : null}
          </div>
          <div className="picker-foot">
            <EndpointTag id="refresh" name="Stay signed in" />
          </div>
        </div>
      ) : null}
    </div>
  )
}

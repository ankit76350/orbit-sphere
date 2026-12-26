import { useEffect } from 'react'
import { lastRefreshedAt, refreshSession } from './api.js'

// A little under the idtoken's 15 minutes, so it is renewed before it runs out.
const EVERY = 14 * 60 * 1000

/**
 * While somebody is signed in, renews the cookies every 14 minutes, and straight away when a tab
 * comes back into view after longer than that. A refused renewal calls onLost, which asks /auth/me
 * again: that settles whether the session really ended or another tab simply renewed it first.
 */
export function useKeepSignedIn(active, onLost) {
  useEffect(() => {
    if (!active) return undefined

    const renew = async () => {
      const answer = await refreshSession()
      if (!answer) onLost()
    }
    const timer = setInterval(renew, EVERY)
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshedAt() > EVERY) renew()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, onLost])
}

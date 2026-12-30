import { useState } from 'react'
import { api, setToken } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { Field, Notice } from '../components/ui'

/**
 * Shown immediately after signing in with a password an administrator set.
 * Until this is done two people know the password, so the app does not let the
 * user past it.
 */
export default function ChangePassword({ forced = false }) {
  const { refresh, signOut } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const mismatch = again.length > 0 && next !== again

  async function submit(event) {
    event.preventDefault()
    setError(null)
    if (next !== again) {
      setError('The two new passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { access_token: token } = await api.post('/api/v1/auth/change-password', {
        current_password: current,
        new_password: next,
      })
      setToken(token)
      setDone(true)
      setCurrent(''); setNext(''); setAgain('')
      await refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={forced ? 'signin-page' : ''}>
      <form className="signin-card" onSubmit={submit}>
        <h1>{forced ? 'Choose your own password' : 'Change your password'}</h1>
        {forced ? (
          <p className="muted">
            Your administrator set the password you just used, so they know it
            too. Choose one only you know before you continue.
          </p>
        ) : null}

        <Notice kind="error" onDismiss={() => setError(null)}>{error}</Notice>
        {done ? <Notice kind="success">Your password has been changed.</Notice> : null}

        <Field label="Current password">
          <input
            type="password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>

        <Field
          label="New password"
          hint="At least 12 characters. A memorable phrase beats a short, cryptic one."
        >
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </Field>

        <Field
          label="New password again"
          error={mismatch ? 'These do not match.' : null}
        >
          <input
            type="password"
            autoComplete="new-password"
            required
            value={again}
            onChange={(e) => setAgain(e.target.value)}
          />
        </Field>

        <button className="btn primary wide" type="submit" disabled={busy || mismatch}>
          {busy ? 'Saving…' : 'Change password'}
        </button>

        {forced ? (
          <button type="button" className="link center" onClick={signOut}>
            Sign out instead
          </button>
        ) : null}
      </form>
    </div>
  )
}

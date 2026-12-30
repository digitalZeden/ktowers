import { useState } from 'react'
import { useAuth } from '../lib/useAuth'
import { useCompany } from '../lib/company'
import { Field, Notice } from '../components/ui'

export default function SignIn() {
  const { signIn } = useAuth()
  const company = useCompany()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await signIn(username.trim(), password)
    } catch (err) {
      // Shown as the server worded it. The server deliberately gives the same
      // message for a wrong password and an unknown user, and the UI must not
      // helpfully distinguish them.
      setError(err.message)
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="signin-page">
      <form className="signin-card" onSubmit={submit}>
        <div className="signin-brand">
          <span className="brand-mark" aria-hidden="true">{company.mark}</span>
          <div>
            <h1>{company.name_en}</h1>
            {company.name_ar && <p lang="ar" dir="rtl"><strong>{company.name_ar}</strong></p>}
            <p className="muted">Leasing and Maintenance</p>
          </div>
        </div>

        <Notice kind="error">{error}</Notice>

        <Field label="Username">
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck="false"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>

        <Field label="Password">
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <button className="btn primary wide" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        <p className="signin-foot muted">
          Accounts are created by the system administrator. If you have
          forgotten your password, ask them to issue a new one.
        </p>
      </form>
    </div>
  )
}

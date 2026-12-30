import { useState } from 'react'
import { api, day } from '../lib/api'
import { ROLE_LABELS, ROLES } from '../lib/useAuth'
import { Confirm, Field, Notice, Pill, Resource, useAsync } from '../components/ui'
import { StaffListAge } from '../maint/common'

/**
 * Account administration — the "one system user creates the rest" screen.
 *
 * The password an administrator issues is shown EXACTLY ONCE, here, because
 * only its argon2 hash is stored and no endpoint can ever return it again.
 * The screen says so plainly, so nobody closes the panel expecting to find it
 * again later.
 */
export default function Users() {
  const [state, retry] = useAsync(() => api.get('/api/v1/users'))
  const [creating, setCreating] = useState(false)
  const [issued, setIssued] = useState(null)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(null)

  async function resetPassword(username) {
    setError(null)
    try {
      const result = await api.post(`/api/v1/users/${username}/reset-password`)
      setIssued(result)
      retry()
    } catch (err) {
      setError(err.message)
    } finally {
      setConfirming(null)
    }
  }

  async function setActive(username, isActive) {
    setError(null)
    try {
      await api.patch(`/api/v1/users/${username}`, { is_active: isActive })
      retry()
    } catch (err) {
      setError(err.message)
    } finally {
      setConfirming(null)
    }
  }

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Users</h1>
          <p className="muted">
            Who can sign in, and what they are allowed to do. A login with an
            employee number is marked when the staff list no longer shows the
            person as active, and switched off after 60 days. When they are
            active again, both are undone.
          </p>
          <StaffListAge />
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>
          New user
        </button>
      </header>

      <Notice kind="error" onDismiss={() => setError(null)}>{error}</Notice>

      {issued ? (
        <div className="panel callout">
          <header className="panel-head">
            <h2>Password for {issued.username}</h2>
          </header>
          <div className="pad">
            <p className="credential mono">{issued.initial_password}</p>
            <p className="muted">
              Give this to {issued.full_name} now. It is stored only as a hash,
              so this is the only time it can be shown — if it is lost, issue a
              new one. They will be asked to choose their own password when
              they first sign in.
            </p>
            <button className="btn" onClick={() => setIssued(null)}>
              I have passed it on
            </button>
          </div>
        </div>
      ) : null}

      <Resource state={state} onRetry={retry}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr>
                <th>Username</th><th>Name</th><th>Employee number</th><th>Role</th>
                <th>Last signed in</th><th>State</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.username}>
                  <td className="mono">{row.username}</td>
                  <td>{row.full_name}</td>
                  <td><EmployeeNumber row={row} onDone={retry} /></td>
                  <td>{ROLE_LABELS[row.role] || row.role}</td>
                  <td>{row.last_login_at ? day(row.last_login_at) : 'never'}</td>
                  <td>
                    {!row.is_active ? (
                      <Pill tone="bad">Deactivated</Pill>
                    ) : row.is_locked ? (
                      <Pill tone="warn">Locked</Pill>
                    ) : row.must_change_password ? (
                      <Pill tone="warn">Password not yet changed</Pill>
                    ) : (
                      <Pill tone="good">Active</Pill>
                    )}
                    {row.is_active && row.inactive_since ? (
                      <p className="low small">
                        Not active in the staff list since {day(row.inactive_since)}.
                        On vacation, or left?
                      </p>
                    ) : null}
                  </td>
                  <td className="row-actions">
                    <button
                      className="link"
                      onClick={() =>
                        setConfirming({
                          title: `Issue a new password for ${row.username}?`,
                          body:
                            'Their current password stops working immediately, '
                            + 'and the new one is shown once.',
                          confirmLabel: 'Issue new password',
                          run: () => resetPassword(row.username),
                        })
                      }
                    >
                      Reset password
                    </button>
                    {row.is_locked ? (
                      <button
                        className="link"
                        onClick={() =>
                          api.post(`/api/v1/users/${row.username}/unlock`).then(retry)
                        }
                      >
                        Unlock
                      </button>
                    ) : null}
                    <button
                      className="link danger"
                      onClick={() =>
                        setConfirming({
                          title: row.is_active
                            ? `Deactivate ${row.username}?`
                            : `Reactivate ${row.username}?`,
                          body: row.is_active
                            ? 'They will not be able to sign in. Their history stays.'
                            : 'They will be able to sign in again.',
                          confirmLabel: row.is_active ? 'Deactivate' : 'Reactivate',
                          danger: row.is_active,
                          run: () => setActive(row.username, !row.is_active),
                        })
                      }
                    >
                      {row.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>

      {creating ? (
        <NewUser
          onClose={() => setCreating(false)}
          onCreated={(result) => {
            setCreating(false)
            setIssued(result)
            retry()
          }}
        />
      ) : null}

      <Confirm
        open={Boolean(confirming)}
        title={confirming?.title}
        body={confirming?.body}
        confirmLabel={confirming?.confirmLabel}
        danger={confirming?.danger}
        onCancel={() => setConfirming(null)}
        onConfirm={() => confirming?.run()}
      />
    </div>
  )
}

function EmployeeNumber({ row, onDone }) {
  const [value, setValue] = useState(null)
  const [error, setError] = useState(null)
  async function save(event) {
    event.preventDefault()
    try {
      await api.patch(`/api/v1/users/${row.username}`, { employee_no: value.trim() })
      setValue(null); setError(null)
      onDone()
    } catch (err) { setError(err.message) }
  }
  if (value === null) return <>{row.employee_no}{' '}
    <button className="link" onClick={() => setValue(row.employee_no ?? '')}>{row.employee_no ? 'Change' : 'Add'}</button></>
  return <form className="row gap" onSubmit={save}>
    <input aria-label={`Employee number of ${row.username}`} maxLength={20} size={8} value={value} onChange={(e) => setValue(e.target.value)} />
    <button className="link">Save</button>
    <button type="button" className="link" onClick={() => setValue(null)}>Cancel</button>
    {error && <span className="field-error" role="alert">{error}</span>}</form>
}

function NewUser({ onClose, onCreated }) {
  const [form, setForm] = useState({
    username: '', full_name: '', role: ROLES.CLERK, email: '', mobile: '', employee_no: '',
  })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  function set(key) {
    return (event) => setForm((f) => ({ ...f, [key]: event.target.value }))
  }

  async function submit(event) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      // No password is sent: the server generates one and returns it once.
      // Letting an admin type one invites a memorable, reused password.
      onCreated(
        await api.post('/api/v1/users', {
          username: form.username.trim().toLowerCase(),
          full_name: form.full_name.trim(),
          role: form.role,
          email: form.email.trim() || null,
          mobile: form.mobile.trim() || null,
          employee_no: form.employee_no.trim() || null,
        }),
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <form
        className="modal wide"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2>New user</h2>
        <Notice kind="error" onDismiss={() => setError(null)}>{error}</Notice>

        <Field label="Username" hint="Letters, digits, dot, dash, underscore.">
          <input
            required minLength={3} autoCapitalize="none" spellCheck="false"
            value={form.username} onChange={set('username')}
          />
        </Field>
        <Field label="Full name">
          <input required value={form.full_name} onChange={set('full_name')} />
        </Field>
        <Field label="Employee number (optional)" hint="As on the staff list. The login then ends when they leave.">
          <input maxLength={20} value={form.employee_no} onChange={set('employee_no')} />
        </Field>
        <Field
          label="Role"
          hint="An administrator can do everything. Every other role is limited to its own work."
        >
          <select value={form.role} onChange={set('role')}>
            {Object.values(ROLES).map((role) => (
              <option key={role} value={role}>{ROLE_LABELS[role]}</option>
            ))}
          </select>
        </Field>
        <Field label="Email (optional)">
          <input type="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Mobile (optional)">
          <input value={form.mobile} onChange={set('mobile')} />
        </Field>

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create and issue a password'}
          </button>
        </div>
      </form>
    </div>
  )
}

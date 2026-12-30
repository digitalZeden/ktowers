import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import { api, day } from '../lib/api'
import {
  Confirm, Fieldset, Input, Money, Notice, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

/**
 * Billing runs: the batch that raises charges and invoices for a period.
 *
 * A past run is a record of what was billed and what was skipped, so the table
 * is the audit trail for "why was this lease not invoiced".
 */
export default function BillingRuns() {
  const { can } = useAuth()
  const [state, retry] = useAsync(() => api.get('/api/v1/billing/runs'))
  const [lock, retryLock] = useAsync(() => api.get('/api/v1/billing/switch'))
  const [result, setResult] = useState(null)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Billing runs</h1>
        <p className="muted">
          Each run bills a period once. Try it as a dry run first.
        </p>
      </header>
      <ReportLinks names={['Payment scheme leases', 'Contracts with ungenerated invoices']}/>

      <Resource state={lock} onRetry={retryLock}>
        {(s) => <Switch key={String(s.is_on)} state={s} onDone={retryLock} />}
      </Resource>

      {can('bill') && (
        <NewRun onDone={(run) => { setResult(run); retry() }} />
      )}

      {result && (
        <>
          <Notice kind="success" onDismiss={() => setResult(null)}>
            Run {result.run_id} finished ({result.status}):{' '}
            {result.charges_created} charges created,{' '}
            {result.invoices_raised} invoices raised, total{' '}
            <Money value={result.total_invoiced} />.
          </Notice>
          {(result.skipped ?? []).length > 0 && (
            <Skipped rows={result.skipped} />
          )}
        </>
      )}

      <section className="panel">
        <Resource state={state} onRetry={retry}
          empty={<p className="muted pad">No billing runs yet.</p>}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th className="num">Run</th><th>Run date</th>
                  <th>Period</th><th>Property</th>
                  <th className="num">Leases</th>
                  <th className="num">Charges</th>
                  <th className="num">Invoices</th>
                  <th className="num">Invoiced</th>
                  <th>Status</th><th>Started</th><th>By</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.run_id}>
                    <td className="num">{r.run_id}</td>
                    <td>{day(r.run_date)}</td>
                    <td>{day(r.period_from)} to {day(r.period_to)}</td>
                    <td className="mono">{r.property_id ?? 'All'}</td>
                    <td className="num">{r.leases_considered}</td>
                    <td className="num">{r.charges_created}</td>
                    <td className="num">{r.invoices_raised}</td>
                    <td className="num"><Money value={r.total_invoiced} /></td>
                    <td>{r.status}{r.skipped?.length>0 && <details><summary>Review {r.skipped.length} skipped</summary>
                      {r.skipped.map(x=><p key={x.lease_ref}>{x.lease_ref} · {x.reason}</p>)}</details>}</td>
                    <td>{day(r.started_at)}</td>
                    <td>{r.started_by || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Resource>
      </section>
    </div>
  )
}

/** Billing stays off until the company decides from which day this system issues its invoices. */
function Switch({ state, onDone }) {
  const { can } = useAuth()
  const [asking, setAsking] = useState(false)
  const [past, setPast] = useState(null)
  const [from, setFrom] = useState('')
  const { save, saving, error } = useSave(async () => {
    await api.put('/api/v1/billing/switch', 
      state.is_on ? { is_on: false } : { is_on: true, bill_from: from })
    onDone()
  })
  // Counted when asked, so that an open page does not show an old figure.
  const count = useSave(async () => {
    setPast(await api.get('/api/v1/billing/switch'))
    setAsking(true)
  })
  const ask = async () => {
    if (state.is_on) { setAsking(true); return }
    try { await count.save() } catch { /* useSave already shows the message */ }
  }
  const leases = past?.imported_leases_past_end ?? 0
  const permits = past?.imported_permits_past_end ?? 0
  const confirm = async () => {
    setAsking(false)
    try { await save() } catch { /* useSave already shows the message */ }
  }
  const changed = state.changed_by
    ? ` Last changed by ${state.changed_by} on ${day(state.changed_at)}.` : ''
  return (
    <section className="panel pad">
      {(error || count.error) && <Notice kind="error">{error || count.error}</Notice>}
      <p>
        <strong>Billing is switched {state.is_on ? 'on' : 'off'}.</strong>{' '}
        {state.is_on ? 'Billing runs issue invoices.'
          : 'No invoice is issued, and only a dry run is possible, until an administrator switches it on.'}
        {state.is_on && ` Leases brought in from another system are billed here from ${day(state.bill_from)}.`}
        {changed}
      </p>
      {can('administerUsers') && !state.is_on && (
        <Input label="Bill from" type="date" value={from} required
               onChange={(e) => setFrom(e.target.value)}
               hint="For leases brought in from another system: the first day it has not billed. A new lease is billed from its start." />
      )}
      {can('administerUsers') && (
        <button type="button" className={`btn ${state.is_on ? 'danger' : ''}`} disabled={saving || count.saving || (!state.is_on && !from)}
                onClick={ask}>
          {state.is_on ? 'Switch billing off' : 'Switch billing on'}
        </button>
      )}
      <Confirm open={asking} danger title={state.is_on ? 'Switch billing off' : 'Switch billing on'}
        body={state.is_on
          ? <p>Manual and automatic billing runs stop until it is switched on again.</p>
          : <>
              {leases + permits > 0 && (
                <p><strong>{leases} lease(s) and {permits} parking permit(s) brought in from another system
                  are past their end date. They will expire at the next daily check.</strong>{' '}
                  Compare them with that system first: the leases are under Reports, Past expiry,
                  and the permits under Parking.</p>
              )}
              <p><strong>Leases brought in from another system are billed here from {day(from)}.</strong>{' '}
                That system must have billed every day before it. A period that crosses it is refused.</p>
              <p>From now on this system issues invoices, by hand and automatically.
                If another system billed until now, stop it first.</p>
            </>}
        confirmLabel={state.is_on ? 'Switch off' : 'Switch on'}
        onConfirm={confirm} onCancel={() => setAsking(false)} />
    </section>
  )
}

function Skipped({ rows }) {
  return (
    <section className="panel">
      <header className="panel-head"><h2>Skipped</h2></header>
      <table className="table compact">
        <thead><tr><th>Lease</th><th>Reason</th></tr></thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={i}>
              <td className="mono">
                {s.lease_ref ?? (typeof s === 'string' ? s : JSON.stringify(s))}
              </td>
              <td>{s.reason ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function NewRun({ onDone }) {
  // A billing run that raises real invoices is not something to trigger by
  // reflex, so the form starts as a dry run and the person has to opt in to
  // the real thing.
  const [form, setForm] = useState({
    period_from: '', period_to: '', property_id: '', dry_run: true,
  })
  const [asking, setAsking] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const { save, saving, error } = useSave(async () => {
    const run = await api.post('/api/v1/billing/runs', {
      period_from: form.period_from,
      period_to: form.period_to,
      property_id: form.property_id.trim() || null,
      dry_run: form.dry_run,
    })
    onDone(run)
  })

  const confirm = async () => {
    setAsking(false)
    try { await save() } catch { /* useSave already shows the message */ }
  }

  return (
    <form className="form panel" onSubmit={(e) => {
      e.preventDefault(); setAsking(true)
    }}>
      {error && <Notice kind="error">{error}</Notice>}
      <Fieldset legend="New run" cols={3}>
        <Input label="Period from" type="date" value={form.period_from}
               onChange={set('period_from')} required />
        <Input label="Period to" type="date" value={form.period_to}
               onChange={set('period_to')} required />
        <Input label="Property ID"
               value={form.property_id} onChange={set('property_id')}
               hint="Leave empty for every property" />
      </Fieldset>
      <label className="check">
        <input type="checkbox" checked={form.dry_run}
               onChange={(e) => setForm({ ...form, dry_run: e.target.checked })} />
        Dry run — work out what would be billed, change nothing
      </label>
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Running…' : form.dry_run ? 'Start dry run' : 'Start run'}
        </button>
      </div>
      <Confirm open={asking} danger={!form.dry_run}
        title={form.dry_run ? 'Start dry run' : 'Start billing run'}
        body={form.dry_run
          ? <p>This works out what would be billed for the period. Nothing
              is issued. Only the run summary is saved.</p>
          : <p>This raises real charges and invoices for{' '}
              {form.period_from} to {form.period_to}. Tenants will owe them.</p>}
        confirmLabel={form.dry_run ? 'Start dry run' : 'Raise invoices'}
        onConfirm={confirm} onCancel={() => setAsking(false)} />
    </form>
  )
}

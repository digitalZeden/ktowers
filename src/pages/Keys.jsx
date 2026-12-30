import ReportLinks from '../components/ReportLinks'
import { useLocation } from 'react-router-dom'
import { useState } from 'react'
import { api, day } from '../lib/api'
import {
  CodeSelect, Confirm, Fieldset, Input, Notice, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

/** Keys out for longer than this are worth a phone call. */
const OVERDUE_DAYS = 30

/**
 * Keys outstanding: every set handed out and not yet returned.
 *
 * Keys are the one asset that leaves the building without an invoice, so the
 * list is the only record of who holds what.
 */
export default function Keys() {
  const { can } = useAuth()
  const [state, retry] = useAsync(() => api.get('/api/v1/reports/keys-outstanding'))
  const [target, setTarget] = useState(null)
  const [notice, setNotice] = useState(null)
  const back = useSave(async (id) => {
    await api.post(`/api/v1/keys/handovers/${id}/return`)
    setNotice('Keys marked as returned.')
    retry()
  })
  const doReturn = async () => {
    const id = target.id
    setTarget(null)
    try { await back.save(id) } catch { /* shown through back.error */ }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Keys</h1>
        <p className="muted">
          Keys handed out and not yet returned. Anything out for more than{' '}
          {OVERDUE_DAYS} days is highlighted.
        </p>
      </header>
      <ReportLinks names={['Key history']}/>

      {notice && (
        <Notice kind="success" onDismiss={() => setNotice(null)}>{notice}</Notice>
      )}
      {back.error && <Notice kind="error">{back.error}</Notice>}

      {can('handOverKeys') && (
        <HandOver onDone={() => { setNotice('Keys handed over.'); retry() }} />
      )}

      <section className="panel">
        <header className="panel-head"><h2>Outstanding</h2></header>
        <Resource state={state} onRetry={retry}
          empty={<p className="muted pad">No keys are out.</p>}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th>Unit</th><th>To</th><th>From</th><th>Handed</th>
                  <th>By</th><th className="num">Days out</th>
                  <th className="num">Keys</th><th>Purpose</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((k) => (
                  <tr key={k.id}>
                    <td className="mono">{k.unit_no || k.unit_id}</td>
                    <td>{k.to_holder}</td>
                    <td>{k.from_holder || '—'}</td>
                    <td>{day(k.handed_at)}</td>
                    <td>{k.handed_by || '—'}</td>
                    <td className={`num ${k.days_out > OVERDUE_DAYS ? 'warn' : ''}`}>
                      {k.days_out}
                    </td>
                    <td className="num">{k.no_of_keys}</td>
                    <td>{k.purpose || '—'}</td>
                    <td>
                      {can('handOverKeys') && (
                        <button type="button" className="ghost"
                                disabled={back.saving}
                                onClick={() => setTarget(k)}>
                          Return
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Resource>
      </section>

      <Confirm
        open={Boolean(target)}
        title="Mark keys as returned?"
        body={target
          ? `${target.no_of_keys} key(s) for unit ${target.unit_no || target.unit_id}, held by ${target.to_holder}.`
          : ''}
        confirmLabel="Mark returned"
        onConfirm={doReturn}
        onCancel={() => setTarget(null)} />
    </div>
  )
}

function HandOver({ onDone }) {
  const { state } = useLocation()
  const blank = {
    unit_id: '', from_holder: '', to_holder: '', lease_id: '',
    amount: '', receipt_ref: '', recipient: '' , no_of_keys: '1', purpose: '', remarks: '',
  }
  const [form, setForm] = useState(() => ({
    ...blank, unit_id: state?.unit_id || '', lease_id: state?.lease_id || '',
  }))
  const [open, setOpen] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error } = useSave(async () => {
    await api.post('/api/v1/keys/handovers', {
      unit_id: Number(form.unit_id),
      from_holder: form.from_holder,
      to_holder: form.to_holder,
      lease_id: form.lease_id === '' ? null : Number(form.lease_id),
      recipient: form.recipient || null,
      receipt_ref: form.receipt_ref || null, amount: form.amount || null,
      no_of_keys: Number(form.no_of_keys),
      purpose: form.purpose || null,
      remarks: form.remarks || null,
    })
    setForm(blank)
    onDone()
  })
  const submit = async () => {
    setOpen(false)
    try { await save() } catch { /* shown through error */ }
  }

  return (
    <form className="form panel"
          onSubmit={(e) => { e.preventDefault(); setOpen(true) }}>
      {error && <Notice kind="error">{error}</Notice>}
      <Fieldset legend="Hand over keys" cols={3}>
        <Input label="Unit id" type="number" min="1" value={form.unit_id}
               onChange={set('unit_id')} required />
        <CodeSelect domain="key_holder" label="From" value={form.from_holder}
               onChange={set('from_holder')} required />
        <CodeSelect domain="key_holder" label="To" value={form.to_holder}
               onChange={set('to_holder')} required />
        <Input label="Lease id" type="number" min="1" value={form.lease_id}
               onChange={set('lease_id')} hint="Leave empty if not tied to a lease" />
        <Input label="Number of keys" type="number" min="1"
               value={form.no_of_keys} onChange={set('no_of_keys')} required />
        <Input label="Recipient name" value={form.recipient} onChange={set('recipient')} />
        <Input label="Receipt reference" value={form.receipt_ref} onChange={set('receipt_ref')} />
        <Input label="Amount" type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} />
        <Input label="Purpose" value={form.purpose} onChange={set('purpose')} />
        <Input label="Remarks" value={form.remarks} onChange={set('remarks')} />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Hand over'}
        </button>
      </div>
      <Confirm
        open={open}
        title="Hand over these keys?"
        body={`${form.no_of_keys} key(s) go from ${form.from_holder} to ${form.to_holder}.`}
        confirmLabel="Hand over"
        onConfirm={submit}
        onCancel={() => setOpen(false)} />
    </form>
  )
}

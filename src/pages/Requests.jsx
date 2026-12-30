import { useState } from 'react'
import { api, day } from '../lib/api'
import { CodeName,
  CodeSelect, Confirm, Empty, Fieldset, Input, Notice, Pill, Resource,
  useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

/** Tenant requests: raised by anyone, closed by a manager. */
const STATUS = {
  open: ['Open', 'warn'],
  in_progress: ['In progress', 'warn'],
  closed: ['Closed', 'good'],
  rejected: ['Rejected', 'neutral'],
}

const BLANK = {
  tenant_id: '', request_type: '', lease_id: '', unit_id: '',
  request_date: '', details: '',
}

export default function Requests() {
  const { can } = useAuth()
  const [status, setStatus] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  // Filters apply on submit only, so typing never fires a request.
  const [applied, setApplied] = useState({ status: '', openOnly: false })
  const [closing, setClosing] = useState(null)

  const [state, retry] = useAsync(() => {
    const p = new URLSearchParams()
    if (applied.status) p.set('status', applied.status)
    if (applied.openOnly) p.set('open_only', 'true')
    const qs = p.toString()
    return api.get(`/api/v1/requests${qs ? `?${qs}` : ''}`)
      .then((b) => b.items ?? b)
  }, [applied])

  return (
    <div className="page">
      <header className="page-head">
        <h1>Requests</h1>
        <p className="muted">What tenants have asked for, and what became of it.</p>
      </header>

      <form className="toolbar row gap" onSubmit={(e) => {
        e.preventDefault()
        setApplied({ status, openOnly })
      }}>
        <Input label="Status" as="select" value={status}
               onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any</option>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="closed">Closed</option>
          <option value="rejected">Rejected</option>
        </Input>
        <label className="check">
          <input type="checkbox" checked={openOnly}
                 onChange={(e) => setOpenOnly(e.target.checked)} />
          Open requests only
        </label>
        <button type="submit">Filter</button>
      </form>

      {can('raiseRequest') && <Raise onSaved={retry} />}

      <section className="panel">
        <header className="panel-head"><h2>Requests</h2></header>
        <Resource state={state} onRetry={retry}
          empty={<Empty title="No requests" />}>
          {(rows) => (
            <table className="table compact">
              <thead>
                <tr>
                  <th>Reference</th><th>Type</th><th>Raised</th><th>Tenant</th>
                  <th>Details</th><th>Status</th><th>Closed by</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const [label, tone] = STATUS[r.status_code]
                    || [r.status_code || '—', 'neutral']
                  const isOpen = r.status_code === 'open'
                    || r.status_code === 'in_progress'
                  return (
                    <tr key={r.request_id}>
                      <td className="mono">{r.request_no}</td>
                      <td><CodeName domain="request_type" code={r.request_type} /></td>
                      <td>{day(r.request_date)}</td>
                      <td className="mono">{r.tenant_id}</td>
                      <td>{r.details || '—'}</td>
                      <td><Pill tone={tone}>{label}</Pill></td>
                      <td>{r.closed_by || '—'}</td>
                      <td>
                        {can('approve') && isOpen && (
                          <button type="button" className="ghost"
                                  onClick={() => setClosing(r)}>Close</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </Resource>
      </section>

      {closing && (
        <CloseRequest key={closing.request_id} request={closing}
                      onCancel={() => setClosing(null)}
                      onClosed={() => { setClosing(null); retry() }} />
      )}
    </div>
  )
}

function Raise({ onSaved }) {
  const [form, setForm] = useState(BLANK)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const nul = (v) => (v === '' ? null : v)
  const { save, saving, error, done } = useSave(async () => {
    await api.post('/api/v1/requests', {
      tenant_id: Number(form.tenant_id),
      request_type: form.request_type,
      lease_id: form.lease_id === '' ? null : Number(form.lease_id),
      unit_id: form.unit_id === '' ? null : Number(form.unit_id),
      request_date: nul(form.request_date),
      details: nul(form.details),
    })
    setForm(BLANK)
    onSaved()
  })

  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save() }}>
      <header className="panel-head"><h2>Raise a request</h2></header>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Request raised.</Notice>}
      <Fieldset legend="Request" cols={3}>
        <Input label="Tenant ID" type="number" min="1" value={form.tenant_id}
               onChange={set('tenant_id')} required />
        <CodeSelect label="Type" domain="request_type"
                    value={form.request_type} onChange={set('request_type')}
                    required />
        <Input label="Request date" type="date" value={form.request_date}
               onChange={set('request_date')} hint="Blank means today" />
        <Input label="Lease ID" type="number" min="1" value={form.lease_id}
               onChange={set('lease_id')} />
        <Input label="Unit ID" type="number" min="1" value={form.unit_id}
               onChange={set('unit_id')} />
      </Fieldset>
      <Input label="Details" as="textarea" rows={3} value={form.details}
             onChange={set('details')} />
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Raise request'}
        </button>
      </div>
    </form>
  )
}

/**
 * Closing is a manager's call because it is the company saying the matter is
 * finished. A resolution is required so the tenant, and whoever reads this
 * later, can see what was done or why it was refused.
 */
function CloseRequest({ request, onCancel, onClosed }) {
  const [resolution, setResolution] = useState('')
  const [rejected, setRejected] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { save, saving, error } = useSave(async () => {
    await api.post(`/api/v1/requests/${request.request_id}/close`,
      { resolution, rejected })
    setConfirming(false)
    onClosed()
  })

  return (
    <form className="form panel" onSubmit={(e) => {
      e.preventDefault()
      setConfirming(true)
    }}>
      <header className="panel-head">
        <h2>Close {request.request_no}</h2>
      </header>
      {error && <Notice kind="error">{error}</Notice>}
      <Input label="Resolution" as="textarea" rows={3} value={resolution}
             onChange={(e) => setResolution(e.target.value)} required />
      <label className="check">
        <input type="checkbox" checked={rejected}
               onChange={(e) => setRejected(e.target.checked)} />
        Reject instead of resolving
      </label>
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={saving || !resolution.trim()}>
          {rejected ? 'Reject request' : 'Close request'}
        </button>
      </div>
      <Confirm open={confirming} danger={rejected}
               title={rejected ? 'Reject this request?' : 'Close this request?'}
               confirmLabel={saving ? 'Saving…' : rejected ? 'Reject' : 'Close'}
               onConfirm={save} onCancel={() => setConfirming(false)}
               body={<p>{request.request_no} will be marked
                 {rejected ? ' rejected' : ' closed'}. This is recorded
                 against your name.</p>} />
    </form>
  )
}

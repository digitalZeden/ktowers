import { useState } from 'react'
import { api, day } from '../lib/api'
import {
  Confirm, Empty, Fieldset, Input, Notice, Pill, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

/**
 * General parking.
 *
 * This is parking for people with no lease — staff and other holders. It is
 * kept apart from tenant permits because a lease is what makes a tenant's
 * parking deposit refundable; without one there is nothing to refund against,
 * and mixing the two would make the deposit figures wrong.
 */
const STATUS = {
  A: ['Active', 'good'],
  E: ['Expired', 'neutral'],
  C: ['Cancelled', 'neutral'],
}

const BLANK = {
  holder_kind: 'employee', holder_name: '', holder_ref: '', property_id: '',
  registration: '', sticker_no: '', bay_no: '', issue_date: '',
  expiry_date: '', remarks: '',
}

export default function GeneralParking() {
  const { can } = useAuth()
  const [state, retry] = useAsync(() =>
    api.get('/api/v1/general-parking?active_only=false')
      .then((b) => b.items ?? b))
  const [cancelling, setCancelling] = useState(null)
  const [cancelError, setCancelError] = useState(null)

  const cancel = async () => {
    try {
      await api.post(`/api/v1/general-parking/${cancelling.general_id}/cancel`)
      setCancelError(null)
      retry()
    } catch (err) {
      setCancelError(err.message)
    }
    setCancelling(null)
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>General parking</h1>
        <p className="muted">
          Parking for people with no lease. Tenant permits are kept separately.
        </p>
      </header>

      {can('writeMasters') && <Issue onSaved={retry} />}
      {cancelError && <Notice kind="error">{cancelError}</Notice>}

      <section className="panel">
        <header className="panel-head"><h2>Issued</h2></header>
        <Resource state={state} onRetry={retry}
          empty={<Empty title="Nothing issued yet" />}>
          {(rows) => (
            <table className="table compact">
              <thead>
                <tr>
                  <th>Holder</th><th>Kind</th><th>Reference</th><th>Vehicle</th>
                  <th>Sticker</th><th>Bay</th><th>Issued</th><th>Expires</th>
                  <th>Status</th><th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const [label, tone] = STATUS[r.status_code]
                    || [r.status_code || '—', 'neutral']
                  return (
                    <tr key={r.general_id}>
                      <td>{r.holder_name}</td>
                      <td>{r.holder_kind === 'employee' ? 'Employee' : 'Other'}</td>
                      <td className="mono">{r.holder_ref || '—'}</td>
                      <td className="mono">{r.registration || '—'}</td>
                      <td className="mono">{r.sticker_no || '—'}</td>
                      <td className="mono">{r.bay_no || '—'}</td>
                      <td>{day(r.issue_date)}</td>
                      <td>{day(r.expiry_date)}</td>
                      <td><Pill tone={tone}>{label}</Pill></td>
                      <td>
                        {can('writeMasters') && r.status_code === 'A' && (
                          <button type="button" className="danger"
                                  onClick={() => setCancelling(r)}>Cancel</button>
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

      <Confirm open={!!cancelling} danger title="Cancel this parking?"
               confirmLabel="Cancel parking" onConfirm={cancel}
               onCancel={() => setCancelling(null)}
               body={<p>The parking held by {cancelling?.holder_name} will be
                 cancelled.</p>} />
    </div>
  )
}

function Issue({ onSaved }) {
  const [form, setForm] = useState(BLANK)
  const [props] = useAsync(() =>
    api.get('/api/v1/properties').then((b) => b.items ?? b))
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error, done } = useSave(async () => {
    const body = {}
    for (const [k, v] of Object.entries(form)) body[k] = v === '' ? null : v
    body.holder_kind = form.holder_kind
    body.holder_name = form.holder_name
    if (body.property_id !== null) body.property_id = Number(body.property_id)
    await api.post('/api/v1/general-parking', body)
    setForm(BLANK)
    onSaved()
  })

  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save() }}>
      <header className="panel-head"><h2>Issue parking</h2></header>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Parking issued.</Notice>}
      <Fieldset legend="Holder" cols={3}>
        <Input label="Kind" as="select" value={form.holder_kind}
               onChange={set('holder_kind')}>
          <option value="employee">Employee</option>
          <option value="other">Other</option>
        </Input>
        <Input label="Holder name" value={form.holder_name}
               onChange={set('holder_name')} required />
        <Input label="Reference" value={form.holder_ref}
               onChange={set('holder_ref')}
               hint="Employee number or other identifier" />
      </Fieldset>
      <Fieldset legend="Space" cols={3}>
        <Input label="Property" as="select" value={form.property_id}
               onChange={set('property_id')}>
          <option value="">—</option>
          {(props.data || []).map((p) => (
            <option key={p.property_id} value={p.property_id}>{p.name_en}</option>
          ))}
        </Input>
        <Input label="Vehicle registration" value={form.registration}
               onChange={set('registration')} />
        <Input label="Sticker number" value={form.sticker_no}
               onChange={set('sticker_no')} />
        <Input label="Bay number" value={form.bay_no}
               onChange={set('bay_no')} />
        <Input label="Issue date" type="date" value={form.issue_date}
               onChange={set('issue_date')} />
        <Input label="Expiry date" type="date" value={form.expiry_date}
               onChange={set('expiry_date')} />
      </Fieldset>
      <Input label="Remarks" value={form.remarks} onChange={set('remarks')} />
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Issue parking'}
        </button>
      </div>
    </form>
  )
}

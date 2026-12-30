import ReportLinks from '../components/ReportLinks'
import TenantPicker from '../components/TenantPicker'
import { useLocation } from 'react-router-dom'
import { useState } from 'react'
import { api, day } from '../lib/api'
import {
  Confirm, Fieldset, Input, Money, Notice, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

const BLANK = {
  external_ref: '', lease_id: '', amount: '',
  received_date: '', method: '', bank_ref: '', cheque_no: '',
  cheque_date: '', remarks: '', collector_id: '', allocate: true, selected: [],
}

/**
 * Money received from tenants, and how much of it has been put against
 * invoices. The Unallocated column is the one to watch: cash that has arrived
 * but is not yet reducing anyone's balance.
 */
export default function Receipts() {
  const { can } = useAuth()
  const [offset, setOffset] = useState(0)
  const [state, retry] = useAsync(signal =>
    api.get(`/api/v1/billing/receipts?limit=31&offset=${offset}`, { signal }), [offset])

  return (
    <div className="page">
      <header className="page-head">
        <h1>Receipts</h1>
        <p className="muted">Payments received, and where they were applied</p>
      </header>
      <ReportLinks names={['Receipt vouchers','Post-dated cheques','Collector assignments','Tenant statement','Issued invoices']}/>

      {can('bill') && <NewReceipt onSaved={() => { setOffset(0); retry() }} />}

      {(offset > 0 || state.data?.length > 30) && <nav className="pager" aria-label="Results">
        <button className="btn" disabled={!offset} onClick={() => setOffset(offset - 30)}>Previous</button>
        <button className="btn" disabled={!(state.data?.length > 30)} onClick={() => setOffset(offset + 30)}>Next</button>
      </nav>}
      <section className="panel">
        <Resource state={state} onRetry={retry}
          empty={<p className="muted pad">No receipts recorded.</p>}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th>Reference</th><th>Received</th>
                  <th className="num">Amount</th>
                  <th className="num">Allocated</th>
                  <th className="num">Unallocated</th>
                  <th>Method</th><th>Collector</th><th>Invoices</th><th>Accounts import</th>
                  {can('bill') && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 30).map((r) => (
                  <tr key={r.receipt_id}>
                    <td className="mono">{r.external_ref}
                      {r.reversed_at && <div className="warn">Reversed {day(r.reversed_at)} by {r.reversed_by}: {r.reversal_reason}</div>}</td>
                    <td>{day(r.received_date)}</td>
                    <td className="num"><Money value={r.amount} /></td>
                    <td className="num"><Money value={r.allocated_amount} /></td>
                    <td className="num">
                      <Money value={r.unallocated}
                             tone={Number(r.unallocated) > 0 ? 'warn' : ''} />
                    </td>
                    <td>{r.method || '—'}</td>
                    <td>{r.collector_id || r.source}</td>
                    <td>{r.allocations.map(a => <div key={a.invoice_id}><a href={`/invoices/${a.invoice_id}`}>#{a.invoice_id}</a> <Money value={a.amount}/></div>)}</td>
                    <td>{r.accounts_status || '—'}</td>
                    {can('bill') && <td>{!r.reversed_at && !r.move_out_id && <ReceiptActions receipt={r} onDone={retry} />}</td>}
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

function ReceiptActions({ receipt, onDone }) {
  const [asking, setAsking] = useState(null)
  const [reason, setReason] = useState('')
  const { save, saving, error } = useSave(async (kind) => {
    await api.post(`/api/v1/billing/receipts/${receipt.receipt_id}/${kind}`,
      kind === 'reverse' ? { reason: reason.trim() } : {})
    onDone()
  })
  const run = kind => { setAsking(null); save(kind) }
  return (
    <>
      {error && <Notice kind="error">{error}</Notice>}
      {Number(receipt.unallocated) > 0 && (
        <button type="button" className="link" disabled={saving}
                onClick={() => setAsking('allocate')}>Match to invoices</button>
      )}{' '}
      <button type="button" className="link" disabled={saving}
              onClick={() => setAsking('reverse')}>Reverse</button>
      <Confirm open={asking === 'allocate'} title="Match to invoices"
        body={<p>Use the remaining <Money value={receipt.unallocated} /> for the oldest open invoices.</p>}
        confirmLabel="Match" onConfirm={() => run('allocate')} onCancel={() => setAsking(null)} />
      {asking === 'reverse' && (
        <form className="form" onSubmit={e => { e.preventDefault(); run('reverse') }}>
          <Input label="Why is this receipt wrong?" value={reason} required
                 hint="Its invoices will be owed again. This cannot be undone."
                 onChange={e => setReason(e.target.value)} />
          <button type="button" className="ghost" onClick={() => setAsking(null)}>Cancel</button>{' '}
          <button type="submit" className="danger" disabled={!reason.trim()}>Reverse receipt</button>
        </form>
      )}
    </>
  )
}

function NewReceipt({ onSaved }) {
  const { state } = useLocation()
  const [form, setForm] = useState(() => ({...BLANK, lease_id: state?.lease_id || ''}))
  const [tenant, setTenant] = useState(state?.tenant || null)
  const [query, setQuery] = useState('')
  const [asking, setAsking] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value,
    ...(k === 'lease_id' ? { selected: [] } : {}) })
  const [open, reload] = useAsync(signal => tenant
    ? api.get(`/api/v1/billing/open-invoices/${tenant.tenant_id}${form.lease_id ? '?lease_id=' + form.lease_id : ''}`, {signal})
    : Promise.resolve([]), [tenant?.tenant_id, form.lease_id])
  const selected = form.selected
  const total = (open.data || []).filter(i => !selected.length || selected.includes(i.invoice_id))
    .reduce((n, i) => n + Math.round(Number(i.outstanding) * 100), 0)

  const { save, saving, error, done } = useSave(async () => {
    const body = {
      external_ref: form.external_ref,
      tenant_id: tenant.tenant_id,
      amount: form.amount,
      received_date: form.received_date,
      lease_id: form.lease_id ? Number(form.lease_id) : null,
      method: form.method || null,
      bank_ref: form.bank_ref || null,
      cheque_no: form.cheque_no || null,
      cheque_date: form.cheque_date || null,
      remarks: form.remarks || null,
      allocate: form.allocate,
      invoice_ids: selected.length ? selected : null,
      collector_id: form.collector_id || null,
    }
    await api.post('/api/v1/billing/receipts', body)
    setForm(BLANK)
    setTenant(null)
    setQuery("")
    onSaved()
  })

  const confirm = async () => {
    setAsking(false)
    try { await save() } catch { /* useSave already shows the message */ }
  }

  return (
    <form className="form panel" onSubmit={(e) => {
      e.preventDefault(); if (tenant) setAsking(true)
    }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Receipt recorded.</Notice>}
      <Fieldset legend="Tenant" cols={1}>
        {tenant ? <div className="row">
          <strong>{tenant.display_name} · {tenant.tenant_ref}</strong>
          <button className="btn" type="button" onClick={() => { setTenant(null); setForm({ ...form, lease_id: '', selected: [] }) }}>Change</button>
        </div> : <TenantPicker query={query} onQuery={setQuery} onPick={setTenant} />}
      </Fieldset>
      <Fieldset legend="Record receipt">
        <Input label="Reference" value={form.external_ref}
               onChange={set('external_ref')} required />
        <Input label="Lease reference" type="number" min="1" value={form.lease_id}
               onChange={set('lease_id')} hint="Optional. Limit allocation to this lease." />
        <Input label="Amount" type="number" step="0.01" min="0.01"
               value={form.amount} onChange={set('amount')} required />
        <Input label="Received on" type="date" value={form.received_date}
               onChange={set('received_date')} required />
        <Input label="Collector" value={form.collector_id} onChange={set('collector_id')} />
        <Input label="Method" required as="select" value={form.method} onChange={set('method')}>
          <option value="">Choose method</option>
          <option value="cash">Cash</option><option value="transfer">Transfer</option>
          <option value="cheque">Cheque</option><option value="card">Card</option>
        </Input>
        <Input label="Bank reference" value={form.bank_ref}
               onChange={set('bank_ref')} />
        <Input label="Cheque number" value={form.cheque_no}
               onChange={set('cheque_no')} />
        <Input label="Cheque date" type="date" value={form.cheque_date}
               onChange={set('cheque_date')} />
        <Input label="Remarks" value={form.remarks}
               onChange={set('remarks')} />
      </Fieldset>

      {/* Allocation is what turns a receipt into a reduced balance: without it
          the cash is on file but the tenant still shows as owing it. */}
      <label className="check">
        <input type="checkbox" checked={form.allocate}
               onChange={(e) => setForm({ ...form, allocate: e.target.checked, selected: [] })} />
        Apply oldest first within the selected invoices, or all open invoices if none selected
      </label>

      {tenant && form.allocate && <Resource state={open} onRetry={reload}
        empty={<p>No open invoices. The receipt will remain unallocated.</p>}>
        {rows => <section className="pad"><h3>Match invoices</h3>
          {rows.map(i => <label className="check" key={i.invoice_id}>
            <input type="checkbox" checked={selected.includes(i.invoice_id)}
              onChange={e => setForm({...form, selected: e.target.checked
                ? [...selected, i.invoice_id] : selected.filter(id => id !== i.invoice_id)})} />
            {i.invoice_no} / Lease {i.lease_id} / {i.issue_date} / <Money value={i.outstanding} />
          </label>)}
          <p>Outstanding <Money value={total/100} /> · Remaining cash after matching <Money value={Math.max(0, Math.round(Number(form.amount)*100)-total)/100} /></p>
        </section>}
      </Resource>}
      <div className="form-actions">
        <button type="submit" disabled={saving || !tenant || (form.allocate && (open.loading || Boolean(open.error)))}>
          {saving ? 'Saving…' : 'Record receipt'}
        </button>
      </div>
      <Confirm open={asking} title="Record receipt"
        body={<p>Record <Money value={form.amount} /> received from tenant{' '}
          {tenant?.display_name} ({tenant?.tenant_ref})
          {selected.length ? `, matched against ${selected.length} selected invoice(s)` : form.allocate ? ', and apply it to their oldest invoices'
            : ', without applying it to any invoice'}. Applied amounts reduce the balance. Accounts import is separate.</p>}
        confirmLabel="Record receipt"
        onConfirm={confirm} onCancel={() => setAsking(false)} />
    </form>
  )
}

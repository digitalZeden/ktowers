import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import { api, day } from '../lib/api'
import {
  Confirm, Fieldset, Input, Money, Notice, Pill, Resource, useAsync, useSave,
} from '../components/ui'
import { today as riyadhToday } from '../lib/dates'
import { useAuth } from '../lib/useAuth'

export default function RaiseInvoices() {
  const { can } = useAuth()
  const [ref, setRef] = useState('')
  const [lease, setLease] = useState('')

  return (
    <div className="page">
      <header className="page-head">
        <h1>Raise invoices</h1>
        <p className="muted">
          Generate charges below. Use the invoice checklist to select or adjust individual lines.
        </p>
      </header>
      <ReportLinks names={['Invoice checklist detail', 'Invoice checklist summary', 'Contracts with ungenerated invoices']}/>

      <form className="toolbar" onSubmit={(e) => {
        e.preventDefault(); setLease(ref.trim())
      }}>
        <input value={ref} onChange={(e) => setRef(e.target.value)}
               placeholder="Lease reference" aria-label="Lease reference" />
        <button type="submit" disabled={!ref.trim()}>Open</button>
      </form>

      {!lease
        ? <p className="muted pad">Enter a lease reference.</p>
        : <Lease leaseRef={lease} canBill={can('bill')} />}
    </div>
  )
}

function Lease({ leaseRef, canBill }) {
  const [nonce, setNonce] = useState(0)
  const refresh = () => setNonce((n) => n + 1)
  const [charges, retryCharges] = useAsync(
    () => api.get(`/api/v1/billing/leases/${leaseRef}/charges`),
    [leaseRef, nonce])

  return (
    <div className="stack">
      {canBill && <Steps leaseRef={leaseRef} onChanged={refresh} />}
      <section className="panel">
        <header className="panel-head"><h2>Charges on this lease</h2></header>
        <Resource state={charges} onRetry={retryCharges}
          empty={<p className="muted pad">
            Nothing worked out yet. Generate charges first.
          </p>}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th>Kind</th><th>Type</th><th>From</th><th>To</th>
                  <th className="num">Amount</th><th className="num">VAT</th>
                  <th className="num">Total</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.charge_id}>
                    <td>{c.charge_kind}</td>
                    <td>{c.invoice_type || '—'}</td>
                    <td>{day(c.period_from)}</td>
                    <td>{day(c.period_to)}</td>
                    <td className="num"><Money value={c.amount} /></td>
                    <td className="num"><Money value={c.vat_amount} /></td>
                    <td className="num"><Money value={c.total} /></td>
                    <td>
                      <Pill tone={c.status === 'invoiced' ? 'good' : 'warn'}>
                        {c.status}
                      </Pill>
                    </td>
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

function Steps({ leaseRef, onChanged }) {
  const today = riyadhToday()
  const [billing] = useAsync(() => api.get('/api/v1/billing/switch'))
  const off = billing.data?.is_on === false
  const [since, setSince] = useState('')
  const [upto, setUpto] = useState(today)
  const [issueDate, setIssueDate] = useState(today)
  const [dueDays, setDueDays] = useState(30)
  const [asking, setAsking] = useState(false)
  const [result, setResult] = useState(null)

  const generate = useSave(async () => {
    const rows = await api.post(
      `/api/v1/billing/leases/${leaseRef}/generate`, { upto, since: since || null })
    setResult({
      kind: 'info',
      text: `${rows.length} charge${rows.length === 1 ? '' : 's'} worked out. `
        + 'Nothing has been invoiced yet.',
    })
    onChanged()
  })

  const raise = async () => {
    setAsking(false)
    try {
      const invoice = await api.post(
        `/api/v1/billing/leases/${leaseRef}/invoice`,
        { upto, issue_date: issueDate, due_days: Number(dueDays) })
      setResult({
        kind: 'success',
        text: `Invoice ${invoice.invoice_no} raised for ${invoice.total}.`,
      })
      onChanged()
    } catch (err) {
      setResult({ kind: 'error', text: err.message })
    }
  }

  return (
    <section className="panel">
      <header className="panel-head"><h2>{leaseRef}</h2></header>
      {result && <Notice kind={result.kind}>{result.text}</Notice>}
      {off && <Notice kind="info">
        Billing is switched off. No charge or invoice can
        be made here until an administrator switches it on under Billing runs.
      </Notice>}
      {generate.error && <Notice kind="error">{generate.error}</Notice>}

      <form className="form" onSubmit={(e) => {
        e.preventDefault(); generate.save()
      }}>
        <Fieldset legend="Step 1 — work out what is due" cols={2}>
          <Input label="From" type="date" value={since}
                 onChange={(e) => setSince(e.target.value)}
                 hint="Leave empty for the whole lease" />
          <Input label="Up to" type="date" value={upto}
                 onChange={(e) => setUpto(e.target.value)}
                 hint="Charges are worked out to this date" />
        </Fieldset>
        <div className="form-actions">
          <button type="submit" disabled={off || generate.saving}>
            {generate.saving ? 'Working…' : 'Generate charges'}
          </button>
        </div>
      </form>

      <form className="form" onSubmit={(e) => {
        e.preventDefault(); setAsking(true)
      }}>
        <Fieldset legend="Step 2 — raise the invoice" cols={3}>
          <Input label="Issue date" type="date" value={issueDate}
                 onChange={(e) => setIssueDate(e.target.value)} />
          <Input label="Payment terms (days)" type="number" min="0" max="365"
                 value={dueDays}
                 onChange={(e) => setDueDays(e.target.value)} />
        </Fieldset>
        <div className="form-actions">
          <button type="submit" className="danger" disabled={off}>Raise invoice</button>
        </div>
      </form>

      <Confirm
        open={asking}
        title={`Raise an invoice on ${leaseRef}`}
        body={'This turns the charges above into a real invoice for the '
          + 'tenant. An invoice cannot be unmade — it can only be cancelled '
          + 'or credited, and both leave a record.'}
        confirmLabel="Raise it"
        danger
        onCancel={() => setAsking(false)}
        onConfirm={raise}
      />
    </section>
  )
}

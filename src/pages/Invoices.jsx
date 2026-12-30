import { useState } from 'react'
import { Link } from 'react-router-dom'
import { day } from '../lib/api'
import { Money, Pill, Resource, useRegister } from '../components/ui'

/** Invoice statuses, spelled out so the desk reads words rather than codes. */
export const INVOICE_STATUS = {
  open: ['Open', 'neutral'],
  partly_paid: ['Part paid', 'warn'],
  paid: ['Paid', 'good'],
  cancelled: ['Cancelled', 'bad'],
}

export function InvoiceStatus({ code }) {
  const [label, tone] = INVOICE_STATUS[code] || [code || '—', 'neutral']
  return <Pill tone={tone}>{label}</Pill>
}

/**
 * Invoices raised against leases.
 *
 * Like Units, the list only re-fetches on submit: a request per keystroke
 * against a table this size makes the screen flicker and the server work for
 * nothing.
 */
export default function Invoices() {
  // The endpoint filters by lease reference, status and unpaid-only. It has
  // no free-text search, so this does not pretend to offer one.
  const [leaseRef, setLeaseRef] = useState('')
  const [status, setStatus] = useState('')
  const [unpaidOnly, setUnpaidOnly] = useState(false)
  const [query, setQuery] = useState({
    leaseRef: '', status: '', unpaidOnly: false,
  })

  const [state, retry, pager, resetPage] = useRegister('/api/v1/billing/invoices', {
    lease_ref: query.leaseRef, status: query.status, unpaid_only: query.unpaidOnly,
  })

  return (
    <div className="page">
      <header className="page-head">
        <h1>Invoices</h1>
        <p className="muted">Every invoice raised, with what is still owed</p>
      </header>

      <form className="toolbar" onSubmit={(e) => {
        e.preventDefault(); resetPage(); setQuery({ leaseRef, status, unpaidOnly })
      }}>
        <input value={leaseRef} onChange={(e) => setLeaseRef(e.target.value)}
               placeholder="Lease reference" aria-label="Lease reference" />
        <select value={status} onChange={(e) => setStatus(e.target.value)}
                aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(INVOICE_STATUS).map(([c, [label]]) => (
            <option key={c} value={c}>{label}</option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={unpaidOnly}
                 onChange={(e) => setUnpaidOnly(e.target.checked)} />
          {' '}Unpaid only
        </label>
        <button type="submit">Search</button>
      </form>

      {pager}
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">No invoices match.</p>}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr>
                <th>Invoice no.</th><th>Issued</th><th>Due</th>
                <th className="num">Subtotal</th><th className="num">VAT</th>
                <th className="num">Total</th><th className="num">Paid</th>
                <th className="num">Outstanding</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.invoice_id}>
                  <td>
                    <Link className="mono" to={`/invoices/${i.invoice_id}`}>
                      {i.invoice_no}
                    </Link>
                  </td>
                  <td>{day(i.issue_date)}</td>
                  <td>{day(i.due_date)}</td>
                  <td className="num"><Money value={i.subtotal} /></td>
                  <td className="num"><Money value={i.vat_amount} /></td>
                  <td className="num"><Money value={i.total} /></td>
                  <td className="num"><Money value={i.paid_amount} /></td>
                  <td className="num">
                    <Money value={i.outstanding}
                           tone={Number(i.outstanding) > 0 ? 'warn' : ''} />
                  </td>
                  <td><InvoiceStatus code={i.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </div>
  )
}

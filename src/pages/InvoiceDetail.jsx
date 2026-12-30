import CollectionPlan from '../components/CollectionPlan'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import {
  CodeSelect, Confirm, Fieldset, Input, Money, Notice, Resource, useAsync,
  useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'
import { InvoiceStatus } from './Invoices'

/**
 * One invoice: its lines, what has been settled, and the credit notes raised
 * against it.
 *
 * Cancelling and crediting both change what a tenant owes, so each sits behind
 * a confirmation that says what will happen. Neither can be quietly undone.
 */
export default function InvoiceDetail() {
  const { invoiceId } = useParams()
  const { can } = useAuth()
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/billing/invoices/${invoiceId}`), [invoiceId])
  const [notes, retryNotes] = useAsync(
    () => api.get(`/api/v1/billing/invoices/${invoiceId}/credit-notes`),
    [invoiceId])

  const refetch = () => { retry(); retryNotes() }

  return (
    <div className="page">
      <Resource state={state} onRetry={retry}>
        {(inv) => (
          <>
            <header className="page-head row">
              <div>
                <h1 className="mono">{inv.invoice_no}</h1>
                <p className="muted">
                  Issued {day(inv.issue_date)} · Due {day(inv.due_date)}
                  {inv.period_from
                    ? ` · Period ${day(inv.period_from)} to ${day(inv.period_to)}`
                    : ''}
                  {inv.erp_ref ? ` · ERP ref ${inv.erp_ref}` : ''}
                  {inv.zatca_status ? ` · ZATCA ${inv.zatca_status}` : ''}
                </p>
              </div>
              <InvoiceStatus code={inv.status} />
            </header>

            {can('bill') && inv.status!=='cancelled' && Number(inv.outstanding)>0 && <div className="no-print"><CollectionPlan invoice={inv}/></div>}
            <section className="tiles">
              <div className="tile">
                <span className="tile-label">Subtotal</span>
                <strong className="tile-value"><Money value={inv.subtotal} /></strong>
              </div>
              <div className="tile">
                <span className="tile-label">VAT</span>
                <strong className="tile-value"><Money value={inv.vat_amount} /></strong>
              </div>
              <div className="tile">
                <span className="tile-label">Total</span>
                <strong className="tile-value"><Money value={inv.total} /></strong>
              </div>
              <div className="tile">
                <span className="tile-label">Paid</span>
                <strong className="tile-value"><Money value={inv.paid_amount} /></strong>
              </div>
              <div className="tile">
                <span className="tile-label">Credited</span>
                <strong className="tile-value"><Money value={inv.credited_amount} /></strong>
              </div>
              <div className="tile">
                <span className="tile-label">Outstanding</span>
                <strong className={`tile-value ${Number(inv.outstanding) > 0 ? 'warn' : ''}`}>
                  <Money value={inv.outstanding} />
                </strong>
              </div>
            </section>

            <section className="panel">
              <header className="panel-head"><h2>Lines</h2></header>
              {(inv.lines ?? []).length === 0 ? (
                <p className="muted pad">This invoice has no lines.</p>
              ) : (
                <table className="table compact">
                  <thead>
                    <tr>
                      <th className="num">#</th><th>Description</th>
                      <th className="num">Amount</th>
                      <th className="num">VAT rate</th>
                      <th className="num">VAT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inv.lines.map((l) => (
                      <tr key={l.line_no}>
                        <td className="num">{l.line_no}</td>
                        <td>{l.description_en || l.description_ar || '—'}</td>
                        <td className="num"><Money value={l.amount} /></td>
                        <td className="num">{l.vat_rate ?? '—'}</td>
                        <td className="num"><Money value={l.vat_amount} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="panel">
              <header className="panel-head"><h2>Credit notes</h2></header>
              <Resource state={notes} onRetry={retryNotes}
                empty={<p className="muted pad">No credit notes raised.</p>}>
                {(rows) => (
                  <table className="table compact">
                    <thead>
                      <tr>
                        <th>Credit note</th><th>Issued</th><th>Reason</th>
                        <th className="num">Subtotal</th>
                        <th className="num">VAT</th>
                        <th className="num">Total</th><th>By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((c) => (
                        <tr key={c.credit_note_id}>
                          <td className="mono">{c.credit_no}</td>
                          <td>{day(c.issue_date)}</td>
                          <td>{c.reason || c.reason_code}</td>
                          <td className="num"><Money value={c.subtotal} /></td>
                          <td className="num"><Money value={c.vat_amount} /></td>
                          <td className="num"><Money value={c.total} /></td>
                          <td>{c.created_by || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Resource>
            </section>

            {can('bill') && inv.status !== 'cancelled' && (
              <div className="no-print">
                <CreditNoteForm invoice={inv} onDone={refetch} />
                <CancelInvoice invoice={inv} onDone={refetch} />
              </div>
            )}
          </>
        )}
      </Resource>
    </div>
  )
}

function CreditNoteForm({ invoice, onDone }) {
  const [reasonCode, setReasonCode] = useState('')
  const [reason, setReason] = useState('')
  const [asking, setAsking] = useState(false)
  const { save, saving, error, done } = useSave(async () => {
    await api.post(`/api/v1/billing/invoices/${invoice.invoice_id}/credit-note`,
      { reason_code: reasonCode, reason: reason || null })
    setReasonCode(''); setReason('')
    onDone()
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
      {done && <Notice kind="success">Credit note raised.</Notice>}
      <Fieldset legend="Raise a credit note">
        <CodeSelect label="Reason code" domain="credit_reason"
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)} required />
        <Input label="Reason" value={reason}
               onChange={(e) => setReason(e.target.value)}
               hint="Said in the tenant's terms — this is kept" />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving || !reasonCode}>
          {saving ? 'Saving…' : 'Raise credit note'}
        </button>
      </div>
      <Confirm open={asking} title="Raise credit note"
        body={<p>This reduces what the tenant owes on {invoice.invoice_no}.
          It cannot be removed afterwards.</p>}
        confirmLabel="Raise credit note"
        onConfirm={confirm} onCancel={() => setAsking(false)} />
    </form>
  )
}

function CancelInvoice({ invoice, onDone }) {
  const [reason,setReason] = useState('')
  const [asking, setAsking] = useState(false)
  const { save, saving, error } = useSave(async () => {
    await api.post(`/api/v1/billing/invoices/${invoice.invoice_id}/cancel`,{reason:reason.trim()})
    onDone()
  })

  const confirm = async () => {
    setAsking(false)
    try { await save() } catch { /* useSave already shows the message */ }
  }

  return (
    <section className="panel pad">
      {error && <Notice kind="error">{error}</Notice>}
      <Input label="Cancellation reason" value={reason} onChange={e=>setReason(e.target.value)}/>
      <button type="button" className="btn danger" disabled={saving || !reason.trim()}
              onClick={() => setAsking(true)}>
        {saving ? 'Cancelling…' : 'Cancel invoice'}
      </button>
      <Confirm open={asking} danger title="Cancel invoice"
        body={<p>{invoice.invoice_no} will be cancelled and stop counting
          towards what the tenant owes. This cannot be undone.</p>}
        confirmLabel="Cancel invoice"
        onConfirm={confirm} onCancel={() => setAsking(false)} />
    </section>
  )
}

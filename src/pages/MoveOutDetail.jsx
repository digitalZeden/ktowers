import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import {
  CodeSelect, Confirm, Fieldset, Input, Money, Notice, Pill, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'
import { MoveOutStatus } from './MoveOuts'

/** A blocker may arrive as a plain sentence or as an object; show either. */
function blockerText(b) {
  if (typeof b === 'string') return b
  if (b && typeof b === 'object') {
    return b.message || b.reason || b.detail || JSON.stringify(b)
  }
  return String(b)
}

/**
 * One move-out: its charges and credits, the security gate, and settlement.
 *
 * Settling is disabled while the API reports blockers. The API enforces the
 * same rule; the button just refuses to invite an attempt that cannot work.
 */
export default function MoveOutDetail() {
  const { moveOutId } = useParams()
  const { can } = useAuth()
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/move-outs/${moveOutId}`), [moveOutId])
  const [reason,setReason] = useState('')
  const [pending, setPending] = useState(null)
  const [notice, setNotice] = useState(null)

  const act = useSave(async (kind) => {
    await api.post(`/api/v1/move-outs/${moveOutId}/${kind}`,kind==='cancel'?{reason}:undefined)
    setNotice(kind === 'settle' ? 'Move-out settled.' : 'Move-out cancelled.')
    retry()
  })
  const run = async () => {
    const kind = pending
    setPending(null)
    try { await act.save(kind) } catch { /* shown through act.error */ }
  }

  return (
    <div className="page">
      <Resource state={state} onRetry={retry}>
        {(m) => {
          const blockers = m.blockers || []
          const items = m.items || []
          const needsClearance = m.requires_security_clearance
            && !m.is_security_cleared
          return (
            <>
              <header className="page-head row">
                <div>
                  <h1 className="mono">{m.lease_ref || `Lease ${m.lease_id}`}</h1>
                  <p className="muted">
                    Move-out {day(m.move_out_date)}
                    {m.days_remaining != null
                      ? ` · ${m.days_remaining} days remaining` : ''}
                  </p>
                </div>
                <MoveOutStatus code={m.status} />
              </header>

              {notice && (
                <Notice kind="success" onDismiss={() => setNotice(null)}>
                  {notice}
                </Notice>
              )}
              {act.error && <Notice kind="error">{act.error}</Notice>}

              {blockers.length > 0 && (
                <Notice kind="error">
                  <strong>Cannot settle yet</strong>
                  <ul>
                    {blockers.map((b, i) => <li key={i}>{blockerText(b)}</li>)}
                  </ul>
                </Notice>
              )}

              <dl className="facts">
                <div className="fact">
                  <dt>Charges</dt><dd><Money value={m.total_charges} /></dd>
                </div>
                <div className="fact">
                  <dt>Credits</dt><dd><Money value={m.total_credits} /></dd>
                </div>
                <div className="fact">
                  <dt>Unpaid invoices</dt><dd><Money value={m.unpaid_invoices} /></dd>
                </div>
                <div className="fact">
                  {/* Positive means money owed BACK to the tenant. */}
                  <dt>Net due to tenant</dt>
                  <dd><strong><Money value={m.net_due_to_tenant} /></strong></dd>
                </div>
                <div className="fact">
                  <dt>Security</dt>
                  <dd>
                    <Pill tone={m.is_security_cleared ? 'good' : 'warn'}>
                      {m.is_security_cleared ? 'Cleared' : 'Not cleared'}
                    </Pill>
                  </dd>
                </div>
              </dl>

              {(m.reason || m.remarks) && (
                <p className="muted">
                  {[m.reason, m.remarks].filter(Boolean).join(' — ')}
                </p>
              )}

              <section className="panel">
                <header className="panel-head"><h2>Charges and credits</h2></header>
                {items.length === 0 ? (
                  <p className="muted pad">Nothing recorded yet.</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Item</th><th>Type</th>
                        <th className="num">Amount</th>
                        <th className="num">VAT</th>
                        <th className="num">Total</th>
                        <th>Period</th><th>Invoice</th><th>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((it, i) => (
                        <tr key={`${it.item_code}-${i}`}>
                          <td className="mono">{it.item_code}</td>
                          <td>{it.direction === 'credit'
                            ? 'Credit to tenant' : 'Charge to tenant'}</td>
                          <td className="num"><Money value={it.amount} /></td>
                          <td className="num"><Money value={it.vat_amount} /></td>
                          <td className="num"><Money value={it.total} /></td>
                          <td>
                            {it.period_from
                              ? `${day(it.period_from)} – ${day(it.period_to)}`
                              : '—'}
                          </td>
                          <td className="mono">
                            {it.is_issued ? (it.invoice_ref || 'Issued')
                              : <span className="warn">not issued</span>}
                          </td>
                          <td>{it.remarks || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              {['open','cleared'].includes(m.status) && <SettlementEditor record={m} onSaved={retry}/>}
              {can('clearMoveOut') && needsClearance && m.status==='open' && (
                <Clearance moveOutId={m.id} onDone={() => {
                  setNotice('Security clearance recorded.')
                  retry()
                }} />
              )}

              {['open','cleared'].includes(m.status) && (
                <div className="form-actions">
                  {can('bill') && (
                    <button type="button"
                            disabled={blockers.length > 0 || act.saving}
                            onClick={() => setPending('settle')}>
                      Settle
                    </button>
                  )}
                  {can('approve') && !items.some(it=>it.is_issued) && <>
                  <Input label="Cancellation reason" value={reason} onChange={e=>setReason(e.target.value)}/>
                  <button type="button" className="ghost" disabled={act.saving || !reason.trim()}
                          onClick={() => setPending('cancel')}>
                    Cancel move-out
                  </button></>}
                </div>
              )}

              <Confirm
                open={pending === 'settle'}
                title="Settle this move-out?"
                body="Charges and credits are finalised and the net figure is fixed. Deposits kept for unpaid invoices pay those invoices."
                confirmLabel="Settle"
                onConfirm={run}
                onCancel={() => setPending(null)} />
              <Confirm
                open={pending === 'cancel'}
                danger
                title="Cancel this move-out?"
                body="The lease stays as it is and the move-out is closed without settlement."
                confirmLabel="Cancel move-out"
                onConfirm={run}
                onCancel={() => setPending(null)} />
            </>
          )
        }}
      </Resource>
    </div>
  )
}

/**
 * The security clearance form.
 *
 * This is the gate a Security user operates in person, which is why it is a
 * separate role and not just a tick box on the lease: the person who walks the
 * unit is not the person who bills it.
 */
function Clearance({ moveOutId, onDone }) {
  const [form, setForm] = useState({
    furniture_out: false, is_transfer: false, is_termination: false,
    move_until_date: '', reason: '',
  })
  const [open, setOpen] = useState(false)
  const flag = (k) => (e) => setForm({ ...form, [k]: e.target.checked })
  const text = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error } = useSave(async () => {
    await api.post(`/api/v1/move-outs/${moveOutId}/clearance`, {
      ...form,
      move_until_date: form.move_until_date || null,
      reason: form.reason || null,
    })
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
      <Fieldset legend="Security clearance">
        <label className="check">
          <input type="checkbox" checked={form.furniture_out}
                 onChange={flag('furniture_out')} /> Furniture is out
        </label>
        <label className="check">
          <input type="checkbox" checked={form.is_transfer}
                 onChange={flag('is_transfer')} /> Transfer to another unit
        </label>
        <label className="check">
          <input type="checkbox" checked={form.is_termination}
                 onChange={flag('is_termination')} /> Termination
        </label>
        <Input label="Move until" type="date" value={form.move_until_date}
               onChange={text('move_until_date')} />
        <Input label="Reason" value={form.reason} onChange={text('reason')} />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Record clearance'}
        </button>
      </div>
      <Confirm
        open={open}
        title="Record security clearance?"
        body="Confirm you have inspected the unit. This releases the security block on settlement."
        confirmLabel="Record clearance"
        onConfirm={submit}
        onCancel={() => setOpen(false)} />
    </form>
  )
}

function SettlementEditor({record,onSaved}) {
  const {can} = useAuth()
  const [item,setItem] = useState('')
  const path = '/api/v1/move-outs/'+record.id
  const {save,error,saving} = useSave(async (action,data)=>{
    if (action==='clearance') await api.put(path+'/clearance-requirement',{required:data})
    if (action==='add') await api.post(path+'/items',data)
    if (action==='issue') await api.post(path+'/items/'+data.code+'/issue',{invoice_ref:data.reference})
    if (action==='remove') await api.del(path+'/items/'+data)
    onSaved()
  })
  if (!can('writeMasters') && !can('bill')) return null
  return <section className="panel form">
    {error && <Notice kind="error">{error}</Notice>}
    {can('writeMasters') && record.status==='open' && <div className="row gap">
      <strong>Security clearance</strong>
      <button disabled={saving || record.requires_security_clearance===true} onClick={()=>save('clearance',true)}>Required</button>
      <button disabled={saving || record.requires_security_clearance===false} onClick={()=>save('clearance',false)}>Not required</button>
    </div>}
    <form onSubmit={e=>{
      e.preventDefault()
      save('add',{item_code:item,...Object.fromEntries([...new FormData(e.currentTarget)].filter(([,v])=>v!==''))})
    }}>
      <Fieldset legend="Add a settlement line" cols={3}>
        <CodeSelect label="Item" domain="moveout_item" value={item} onChange={e=>setItem(e.target.value)} required/>
        <Input label="Amount" name="amount" min="0" type="number" step="0.01" required/>
        <Input label="VAT" name="vat_amount" min="0" type="number" step="0.01"/>
        <Input label="From" name="period_from" type="date"/>
        <Input label="To" name="period_to" type="date"/>
        <Input label="Remarks" name="remarks"/>
      </Fieldset>
      <button disabled={saving}>Add line</button>
    </form>
    {record.items.filter(it=>!it.is_issued).map(({item_code:code})=>
      <form key={code} className="row gap" onSubmit={e=>{
        e.preventDefault()
        if (window.confirm('Lock this line against the issued document?'))
          save('issue',{code,reference:e.currentTarget.elements.reference.value})
      }}>
        <strong>{code}</strong>
        {can('bill') && <><Input label="Issued document reference" name="reference" required/>
          <button disabled={saving}>Record issue</button></>}
        <button className="ghost" type="button" disabled={saving}
          onClick={()=>window.confirm('Remove this unissued line?') && save('remove',code)}>Remove line</button>
      </form>)}
  </section>
}

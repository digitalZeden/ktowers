import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import {useAuth} from '../lib/useAuth'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, day } from '../lib/api'
import { Money, Pill, Resource, useRegister, useSave, Fieldset, Input, Notice } from '../components/ui'

const STATUS = {
  open: ['Open', 'warn'],
  cleared: ['Cleared','good'],
  settled: ['Settled', 'good'],
  cancelled: ['Cancelled', 'neutral'],
}

/** A move-out status in words, falling back to the raw code if it is new. */
export function MoveOutStatus({ code }) {
  const [label, tone] = STATUS[code] || [code || '—', 'neutral']
  return <Pill tone={tone}>{label}</Pill>
}

/**
 * Move-outs: every tenant leaving, what they owe and what is owed back.
 *
 * A move-out is settled in one place so the final statement is a single
 * figure, not a trail of separate invoices someone has to add up by hand.
 */
export default function MoveOuts() {
  const {can} = useAuth()
  const [status, setStatus] = useState('')
  const [state,retry,pager,resetPage] = useRegister('/api/v1/move-outs',{status})

  return (
    <div className="page">
      <header className="page-head">
        <h1>Move-outs</h1>
        <p className="muted">
          Each row is a lease being closed. Open the row to clear security,
          review the charges and credits, and settle.
        </p>
      </header>
      <ReportLinks names={['Move-out drafts']}/>

      {can('writeMasters') && <OpenSettlement/>}
      {pager}
      <section className="panel">
        <header className="panel-head toolbar">
          <h2>Move-outs</h2>
          <select value={status} onChange={(e) => {resetPage(); setStatus(e.target.value)}}
                  aria-label="Status filter">
            <option value="">Any status</option>
            <option value="open">Open</option>
            <option value="cleared">Cleared</option>
            <option value="settled">Settled</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </header>
        <Resource state={state} onRetry={retry}
          empty={<p className="muted pad">No move-outs match.</p>}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th>Lease</th><th>Move-out date</th>
                  <th className="num">Days remaining</th>
                  <th className="num">Charges</th>
                  <th className="num">Credits</th>
                  <th className="num">Net due to tenant</th>
                  <th>Security cleared</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="mono">
                      <Link to={`/move-outs/${m.id}`}>
                        {m.lease_ref || `Lease ${m.lease_id}`}
                      </Link>
                    </td>
                    <td>{day(m.move_out_date)}</td>
                    <td className="num">{m.days_remaining ?? '—'}</td>
                    <td className="num"><Money value={m.total_charges} /></td>
                    <td className="num"><Money value={m.total_credits} /></td>
                    {/* Positive means money owed BACK to the tenant, not income. */}
                    <td className="num"><Money value={m.net_due_to_tenant} /></td>
                    <td>
                      <Pill tone={m.is_security_cleared ? 'good' : 'warn'}>
                        {m.is_security_cleared ? 'Cleared' : 'Not cleared'}
                      </Pill>
                    </td>
                    <td><MoveOutStatus code={m.status} /></td>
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

function OpenSettlement() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const {save,saving,error} = useSave(async form=>{
    const {lease,...data} = Object.fromEntries([...new FormData(form)].filter(([,v])=>v!==''))
    const result = await api.post('/api/v1/move-outs/lease/'+encodeURIComponent(lease),data)
    navigate('/move-outs/'+result.id)
  })
  return <details open={Boolean(state?.lease_ref)} className="panel pad"><summary>Open a move-out</summary>
    <form className="form" onSubmit={e=>{e.preventDefault();save(e.currentTarget)}}>
      {error && <Notice kind="error">{error}</Notice>}
      <Fieldset legend="Settlement">
        <Input label="Lease reference" name="lease" defaultValue={state?.lease_ref} required pattern="[0-9]+"/>
        <Input label="Unit ID" name="unit_id" defaultValue={state?.unit_id} type="number" min="1"/>
        <Input label="Move-out date" name="move_out_date" type="date" required/>
        <Input label="Reason" name="reason" required/>
      </Fieldset>
      <button disabled={saving}>Open settlement</button>
    </form>
  </details>
}

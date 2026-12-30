import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { Fieldset, Input, Money, Notice, Resource, useAsync, useSave } from './ui'

const terms = {1:'Monthly',3:'Quarterly',6:'Semi-annually',12:'Annually'}

export function Frequency({value,onChange,disabled}) {
  return <Input label="Billing frequency" as="select" value={value ?? ''} onChange={onChange} disabled={disabled}>
    <option value="">Use payment scheme</option>
    {Object.entries(terms).map(([n,name]) => <option key={n} value={n}>{name}</option>)}
  </Input>
}

export default function ContractSettings({lease,onSaved}) {
  const {can} = useAuth()
  const [frequency,setFrequency] = useState(lease.billing_months || '')
  const [vat,setVat] = useState(lease.has_vat)
  const [form,setForm] = useState({
    ejar_contract_id:lease.ejar_contract_id || '', lawyer_case_id:lease.lawyer_case_id || '',
    simah_reported:lease.simah_reported, simah_defaulter:lease.simah_defaulter,
    simah_account_closed:lease.simah_account_closed,
    proposed_termination_date:lease.proposed_termination_date || '', automatic_from:lease.automatic_from || '',
  })
  const manager = can('approve')
  const draft = lease.is_editable && can('writeMasters')
  const path = `/api/v1/leases/${lease.lease_ref}`
  const change = key => e => setForm({...form,[key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value})
  const {save,saving,error} = useSave(async () => {
    if (draft) await api.patch(path,{billing_months:Number(frequency) || null, has_vat:vat})
    if (manager && !draft) {
      const data = Object.fromEntries(Object.entries(form).map(([k,v]) => [k,v === '' ? null : v]))
      await api.put(path+'/registration',data)
    }
    onSaved()
  })
  return <form className="form panel" onSubmit={e => {
    e.preventDefault()
    if (!form.automatic_from || form.automatic_from === lease.automatic_from ||
      window.confirm('Enable automatic issue for all instalments due from this date, including past periods?')) save()
  }}>
    {error && <Notice kind="error">{error}</Notice>}
    <Fieldset legend="Contract billing">
      <Frequency value={frequency} onChange={e=>setFrequency(e.target.value)} disabled={!draft}/>
      <label className="check"><input type="checkbox" checked={vat} disabled={!draft}
        onChange={e=>setVat(e.target.checked)}/>VAT is charged on this lease</label>
      <Input label="Automatic invoicing from" type="date" min={lease.commencement_date} max={lease.expiry_date}
        value={form.automatic_from} onChange={change('automatic_from')}
        disabled={!manager || lease.status_code !== 'A' || !lease.billing_months}/>
      {lease.billing_retry_at && (
        <Notice kind="error">
          Automatic invoicing failed. The local service will retry at or after{' '}
          <time dateTime={lease.billing_retry_at}>
            {new Date(lease.billing_retry_at).toLocaleString()}
          </time>. Review the skipped lease in Billing runs.
        </Notice>
      )}
      <p>Last successful check {lease.checked_through || '—'}. A blank start date keeps invoicing manual.</p>
    </Fieldset>
    <p className="muted">Frequency sets rent periods from commencement. The payment scheme supplies additional charges.
      A manager can enable automatic issue after approval. Missed periods are checked when the local service restarts.</p>
    {lease.billing_months && <RentCalendar path={path}/>}
    <Fieldset legend="Registration and alerts">
      <Input label="Ejar contract ID" value={form.ejar_contract_id} onChange={change('ejar_contract_id')} disabled={!manager || draft}/>
      <Input label="Lawyer case" value={form.lawyer_case_id} onChange={change('lawyer_case_id')} disabled={!manager || draft}/>
      <Input label="Proposed termination" type="date" min={lease.commencement_date} max={lease.expiry_date}
        value={form.proposed_termination_date} onChange={change('proposed_termination_date')} disabled={!manager || draft}/>
      {['simah_reported','simah_defaulter','simah_account_closed'].map(k =>
        <label className="check" key={k}><input type="checkbox" checked={form[k]} disabled={!manager || draft}
          onChange={change(k)}/>{k.replaceAll('_',' ').toUpperCase()}</label>)}
    </Fieldset>
    <p>Flags are local. No external registration or reporting occurs.</p>
    <div className="form-actions">
      <Link to={`/parking?lease=${lease.lease_id}`}>Lease parking</Link>
      <Link to={`/registers?name=Issued%20invoices&lease=${lease.lease_ref}`}>Balances and rescheduling</Link>
      {(draft || manager) && <button disabled={saving}>Save contract settings</button>}
    </div>
  </form>
}

export function DiaryNote({leaseId,onSaved}) {
  const {can} = useAuth()
  const [note,setNote] = useState('')
  const {save,saving,error} = useSave(async () => {
    await api.post(`/api/v1/leases/${leaseId}/diary`,{event_type:'note',note})
    setNote('')
    onSaved()
  })
  if (!can('approve')) return null
  return <form className="form" onSubmit={e=>{e.preventDefault();save()}}>
    {error && <Notice kind="error">{error}</Notice>}
    <Input label="Diary note" value={note} onChange={e=>setNote(e.target.value)} required/>
    <button disabled={saving || !note.trim()}>Add note</button>
  </form>
}

function RentCalendar({path}) {
  const [state,retry] = useAsync(()=>api.get(path+'/rent-calendar'),[path])
  return <details className="pad">
    <summary>Preview saved rent schedule</summary>
    <p>Contract rent and VAT only. Additional charges, manual adjustments and receipts are separate.</p>
    <Resource state={state} onRetry={retry} empty={<p>Save annual rent and unit details to see dates.</p>}>
      {rows=><table className="table compact">
        <thead><tr><th>Due</th><th>Through</th><th>Rent</th><th>VAT</th><th>Total</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.start}>
          <td>{r.start}</td><td>{r.end}</td>
          <td><Money value={r.rent}/></td><td><Money value={r.vat}/></td>
          <td><Money value={Number(r.rent)+Number(r.vat)}/></td>
        </tr>)}</tbody>
      </table>}
    </Resource>
  </details>
}

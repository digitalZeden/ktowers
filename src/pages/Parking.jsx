import {useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {useAuth} from '../lib/useAuth'
import {Input, Fieldset, Notice, useSave} from '../components/ui'
import ReportLinks from '../components/ReportLinks'
import { api, day } from '../lib/api'
import { Money, Pill, Resource, useAsync } from '../components/ui'

/**
 * Parking: bays by floor, permits, and the deposits held against them.
 *
 * The page says plainly that the fee is refundable, because that is the whole
 * point — this money is the tenant's, held, not the company's income.
 */
export default function Parking() {
  const {can} = useAuth()
  const [params] = useSearchParams()
  const [version,bump] = useState(0)
  const [notice,setNotice] = useState(null)
  const [floors, retryFloors] = useAsync(() => api.get('/api/v1/reports/parking'))
  const [money, retryMoney] = useAsync(() =>
    can('viewLeasing') ? api.get('/api/v1/reports/parking-deposits') : Promise.resolve(null))

  return (
    <div className="page">
      <header className="page-head">
        <h1>Parking</h1>
        <p className="muted">
          A tenant may take as many spaces as they need. Each one carries a
          refundable deposit, returned when they leave.
        </p>
      </header>
      <ReportLinks names={['Parking and sticker number', 'Parking summary']}/>

      <ParkingActions key={version} params={params} onSaved={()=>{bump(version+1);retryFloors();retryMoney()}} />
      {can('viewLeasing') && <Resource state={money} onRetry={retryMoney}>
        {(m) => (
          <section className="tiles">
            <div className="tile">
              <span className="tile-label">Deposits held</span>
              <strong className="tile-value"><Money value={m.held} /></strong>
              <span className="tile-sub muted">refundable — owed back</span>
            </div>
            <div className="tile">
              <span className="tile-label">Still owed</span>
              <strong className="tile-value"><Money value={m.still_owed} /></strong>
              <span className="tile-sub muted">not yet refunded</span>
            </div>
            <div className="tile">
              <span className="tile-label">Leases with spaces</span>
              <strong className="tile-value">{m.leases_with_spaces ?? 0}</strong>
              <span className="tile-sub muted">one permit per space</span>
            </div>
            <div className="tile">
              <span className="tile-label">Needing attention</span>
              <strong className={`tile-value ${m.disagreements ? 'warn' : ''}`}>
                {m.disagreements ?? 0}
              </strong>
              <span className="tile-sub muted">
                fee and register disagree
              </span>
            </div>
          </section>
        )}
      </Resource>}

      <section className="panel">
        <header className="panel-head"><h2>Bays by floor</h2></header>
        <Resource state={floors} onRetry={retryFloors}
          empty={<p className="muted pad">No bays on record.</p>}>
          {(rows) => (
            <table className="table compact">
              <thead>
                <tr>
                  <th>Property</th><th>Floor</th>
                  <th className="num">Bays</th><th className="num">Free</th>
                  <th className="num">Taken</th><th className="num">Permits</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.property_id}-${r.floor_code}`}>
                    <td className="mono">{r.property_id}</td>
                    <td>{r.floor_code || '—'}</td>
                    <td className="num">{r.bays}</td>
                    <td className="num">{r.vacant}</td>
                    <td className="num">{r.occupied}</td>
                    <td className="num">{r.active_permits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Resource>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Permits</h2></header>
        {notice && <Notice kind="success" onDismiss={()=>setNotice(null)}>{notice}</Notice>}
        <Permits key={version} lease={params.get('lease')} onSaved={message=>{setNotice(message);bump(version+1);retryFloors();retryMoney()}}/>
      </section>
    </div>
  )
}

function Permits({lease,onSaved}) {
  const {can} = useAuth()
  const {save,saving,error} = useSave(async(id)=>{
    const cancelled = await api.post(`/api/v1/parking/permits/${id}/cancel`)
    onSaved(`Permit cancelled. ${cancelled.message}`)
  })
  const [state, retry] = useAsync(() =>
    api.get('/api/v1/parking/permits'+(lease?'?lease_id='+encodeURIComponent(lease):'')),[lease])
  return (
    <Resource state={state} onRetry={retry}
      empty={<p className="muted pad">No permits issued.</p>}>
      {(rows) => (
        <table className="table">
          <thead>
            <tr>
              <th>Permit / sticker</th><th>Bay</th><th>Held by</th><th>Vehicle</th>
              {can('viewLeasing') && <th className="num">Deposit</th>}<th>Issued</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.id} / {r.sticker_no}<div>{error && <Notice kind="error">{error}</Notice>}</div>
                  {can('handOverKeys') && r.status_code==='A' && <button className="link" disabled={saving}
                    onClick={()=>window.confirm(r.deposit_id && (r.issued_by || 'migration')==='migration'
                      ? 'Cancel this permit and release the bay? It came from another system: check there whether its deposit was refunded.'
                      : r.deposit_id
                      ? 'Cancel this permit and release the bay? The deposit stays held and is refunded with the move-out.'
                      : 'Cancel this permit and release the bay?') && save(r.id)}>Cancel permit</button>}
                </td>
                <td className="mono">{r.bay_no || '—'}</td>
                <td>{r.holder_name || '—'}</td>
                <td className="mono">{r.vehicle_reg || '—'}</td>
                {can('viewLeasing') && <td className="num"><Money value={r.fee_amount} /></td>}
                <td>{day(r.issue_date)} / {day(r.expiry_date)}</td>
                <td>
                  <Pill tone={r.status_code === 'A' ? 'good' : 'neutral'}>
                    {r.status_code === 'A' ? 'Active'
                      : r.status_code === 'E' ? 'Expired' : r.status_code}
                  </Pill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Resource>
  )
}

function ParkingActions({params,onSaved}) {
  const {can} = useAuth()
  const [bays] = useAsync(()=>api.get('/api/v1/parking/bays?status_code=V'))
  const {save,saving,error} = useSave(async form=>{
    const values = Object.fromEntries([...new FormData(form)].filter(([,v])=>v!==''))
    await api.post('/api/v1/parking/'+form.dataset.action,values)
    onSaved()
  })
  const submit = e=>{e.preventDefault();save(e.currentTarget)}
  if (!can('handOverKeys')) return null
  return <section className="panel pad">
    {error && <Notice kind="error">{error}</Notice>}
    {can('writeMasters') && <details><summary>New parking bay</summary>
      <form className="form" data-action="bays" onSubmit={submit}>
        <Fieldset legend="Bay details">
          <Input name="property_id" label="Property ID" required/>
          <Input name="bay_no" label="Bay number" required/>
          <Input name="floor_code" label="Floor"/>
        </Fieldset><button disabled={saving}>Create bay</button>
      </form>
    </details>}
    <details open={params.has('lease')}><summary>New sticker or permit</summary>
      <form className="form" data-action="permits" onSubmit={submit}>
        <Fieldset legend="Issue a parking sticker" cols={3}>
          <Input label="Lease" name="lease_id" type="number" required defaultValue={params.get('lease')||''}/>
          <Input label="Bay" name="bay_no" as="select"><option value="">Unassigned</option>
            {bays.data?.map(b=><option key={b.bay_no} value={b.bay_no}>{b.bay_no} · {b.property_id}</option>)}</Input>
          <Input label="Holder" name="holder_name" required/>
          <Input label="Registration" name="vehicle_reg" defaultValue={params.get('plate')||''} required/>
          <Input label="Sticker number" name="sticker_no" required/>
          <Input label="Issue date" name="issue_date" type="date" required/>
          <Input label="Expires" name="expiry_date" type="date"/>
          {can('writeMasters') && <Input label="Refundable deposit" name="fee_amount" type="number" min="0" step="0.01"/>}
          <Input label="Remarks" name="remarks"/>
        </Fieldset><button disabled={saving}>Issue sticker</button>
      </form>
    </details>
  </section>
}

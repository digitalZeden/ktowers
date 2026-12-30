import { useState } from 'react'
import { Resource } from '../components/ui'
import { DeskHeader, Grid, LeaseLink, Panel, Properties, percent, statusNames, useDesk } from './common'

const labels = { F: 'Female', M: 'Male', U: 'Unspecified' }
export default function Gender() {
  const [property, setProperty] = useState('')
  const [status, setStatus] = useState('A')
  const [gender, setGender] = useState('')
  const [catalogue, refresh] = useDesk('summary')
  const [result, reload] = useDesk('gender?' + new URLSearchParams({ property_id: property, status, gender }))
  const names = new Map(catalogue.data?.properties.map(p => [p.property_id, p.name]))
  return <div className="desk">
    <DeskHeader title="Lease information by gender" refresh={() => {refresh(); reload()}}/>
    <div className="desk-tools">
      <Resource state={catalogue} onRetry={refresh}>{d => <Properties items={d.properties} value={property} onChange={setProperty}/>}</Resource>
      <label>Lease status <select value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(statusNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
    </div>
    <Resource state={result} onRetry={reload}>{data => {
      const counts = Object.fromEntries(data.counts.map(row => [row.gender, row.contracts]))
      const total = data.counts.reduce((n, row) => n + row.contracts, 0)
      return <>
        <Panel title="Lease contracts" actions={<strong>{total} total</strong>}>
          <div className="gender-rows">{Object.entries(labels).map(([key, name]) => {
            const n = counts[key] || 0
            return <button key={key} className="btn gender-row" aria-pressed={key === gender} onClick={() => setGender(key)}>
              <span>{name}</span><meter min={0} max={total || 1} value={n} aria-label={name}/>
              <strong>{n}</strong><span>{percent(n, total)}</span>
            </button>
          })}</div>
          <p className="desk-caption">Each contract counts once, using the tenant’s recorded gender. Unspecified includes companies and missing values. Select a row to view contracts.</p>
        </Panel>
        {gender && <Panel title={labels[gender] + ' · contracts'} actions={<button className="btn no-print" onClick={() => setGender('')}>Close</button>}>
          <Grid headers={['Lease', 'Tenant ID', 'Property', 'Start', 'Expiry', 'Status']} rows={data.contracts.map(r => [
            <LeaseLink key={r.lease_ref} row={r}/>, r.tenant_ref, names.get(r.property_id), r.commencement_date, r.expiry_date, statusNames[r.status]])}/>
        </Panel>}
      </>
    }}</Resource>
  </div>
}

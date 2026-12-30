import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Resource } from '../components/ui'
import { DeskHeader, Grid, LeaseLink, Panel, Properties, Report, money, percent, statusNames, useDesk } from './common'
import { longDate } from './overviewParts'
import UnitDetails from './UnitDetails'
import { groups, placeKey, totals } from './inventory'

const columns = ['Occupied', 'Vacant', 'Maintenance', 'Booked', 'Police case', 'Fixed renovation', 'Total', 'Occupied %', 'Vacant %', 'Sold']
const occupancy = n => [n.O, n.V, n.M, n.B, n.P, n.F, n.stock, percent(n.O, n.stock), percent(n.stock - n.O, n.stock), n.S]
const sum = rows => rows.reduce((n, r) => n + Math.round(Number(r.balance) * 100), 0) / 100

function Receivables({ data, property }) {
  const [filter, setFilter] = useState(null)
  const rows = data.filter(r => !property || r.property_id === property)
  const statuses = ['A', 'T', ...new Set(rows.map(r => r.status).filter(k => !['A', 'T'].includes(k)))]
  return <>
    <div className="ar-strip">
      {['', ...statuses].map(k => <button className="btn" key={k} aria-pressed={filter === k}
        onClick={() => setFilter(k === filter ? null : k)}>
        <span>{k ? statusNames[k] + ' leases' : 'Receivables to date'}</span>
        <strong><small>SAR</small> {money(sum(rows.filter(r => !k || r.status === k)))}</strong>
      </button>)}
    </div>
    {filter !== null && <Panel title={(statusNames[filter] || 'All') + ' · outstanding by lease'}
      actions={<button className="btn no-print" onClick={() => setFilter(null)}>Close</button>}>
      <Report path={'receivables?' + new URLSearchParams({ property_id: property, status: filter })}>{items =>
        <Grid headers={['Lease', 'Tenant', 'Property', 'Status', 'Balance (SAR)']}
          rows={items.map(r => [<LeaseLink row={r} key={r.lease_ref}/>,
            <Link key={r.tenant_ref} to={'/tenant-balance?tenant=' + r.tenant_ref}>{r.tenant_ref}</Link>,
            r.property, statusNames[r.status], money(r.balance)])}/>}
      </Report>
    </Panel>}
  </>
}

function Inventory({ data, property }) {
  const [hidden, setHidden] = useState([])
  const [rooms, setRooms] = useState(false)
  const [detail, setDetail] = useState(null)
  const names = Object.fromEntries(data.properties.map(p => [p.property_id, p.name]))
  const locations = groups(data.inventory.filter(r => !property || r.property_id === property), placeKey)
  const label = r => (property ? '' : names[r.property_id] + ' · ') + r.location + (r.location_code ? ' (' + r.location_code + ')' : '')
  const visible = locations.filter(list => !hidden.includes(placeKey(list[0])))
  const selected = visible.flat()
  const areaProperties = data.properties.filter(p => p.let_by_area)
  const show = (r, room) => setDetail({ title: label(r), property_id: r.property_id,
    location_code: r.location_code, ...(room ? { bedrooms: r.bedrooms } : {}) })
  const stockRow = (list, room = false) => {
    const r = list[0]
    return [<button className="link" key={placeKey(r)} onClick={() => show(r, room)}>{label(r)}</button>,
      ...(room ? [r.bedrooms ?? 'Unspecified'] : []), ...occupancy(totals(list)),
      <button key="detail" className="btn no-print" onClick={() => show(r, room)}>Detail</button>]
  }
  return <>
    <Panel title="Unit status by location" actions={<span>{visible.length} of {locations.length} locations</span>}>
      <details className="desk-choices no-print">
        <summary>Choose locations</summary>
        <div className="desk-tools">
          <button className="btn" onClick={() => {setHidden([]); setDetail(null)}}>All locations</button>
          {locations.map(([r]) => {
            const k = placeKey(r)
            return <label key={k}><input type="checkbox" checked={!hidden.includes(k)}
              onChange={e => {setHidden(e.target.checked ? hidden.filter(x => x !== k) : [...hidden, k]); setDetail(null)}}/> {label(r)}</label>
          })}
        </div>
      </details>
      <Grid caption="Unit status by location" headers={['Location', ...columns, '']} rows={visible.map(list => stockRow(list))}
        foot={['Total', ...occupancy(totals(selected)), '']}/>
      <p className="desk-caption">Active inventory only. Total excludes sold units. Vacant % includes all unsold units outside occupancy, including booked and restricted units. Vacant count shows available units only.</p>
    </Panel>
    {areaProperties.map(p => {
      const n = totals(data.inventory.filter(r => r.property_id === p.property_id))
      return <Panel key={p.property_id} title={p.name + ' · area status'} actions={<button className="btn no-print"
        onClick={() => setDetail({ title: p.name, property_id: p.property_id })}>Area detail</button>}>
        <Grid headers={['Total m²', 'Occupied m²', 'Occupied %', 'Vacant m²', 'Vacant %', 'Available m²']}
          rows={[[money(n.area / 100), money(n.letArea / 100), percent(n.letArea, n.area), money((n.area - n.letArea) / 100),
            percent(n.area - n.letArea, n.area), money(n.freeArea / 100)]]}/>
        <p className="desk-caption">Entire property, independent of location filters. Vacant area is total less occupied. Available area includes only units marked vacant. {n.missing > 0 && n.missing + ' units have no recorded area.'}</p>
      </Panel>
    })}
    <Panel title="Rooms by location" actions={<button className="btn no-print" aria-expanded={rooms} onClick={() => {setRooms(!rooms); setDetail(null)}}>
      {rooms ? 'Hide report' : 'Room-wise report'}</button>}>
      {rooms && <Rooms rows={selected} stockRow={stockRow}/>}
    </Panel>
    {detail && <UnitDetails scope={detail} close={() => setDetail(null)}/>}
  </>
}

function Rooms({ rows, stockRow }) {
  const grouped = groups(rows, r => JSON.stringify([placeKey(r), r.bedrooms]))
  return <Grid headers={['Location', 'Bedrooms', ...columns, '']} rows={grouped.map(g => stockRow(g, true))}
    foot={['Total', '', ...occupancy(totals(rows)), '']}/>
}

export default function Management() {
  const [state, retry] = useDesk('summary')
  const [property, setProperty] = useState('')
  const [refresh, setRefresh] = useState(0)
  return <div className="desk management">
    <DeskHeader title="Leasing dashboard" refresh={() => {setRefresh(refresh + 1); retry()}}/>
    <Resource state={state} onRetry={retry}>{d => <>
      <div className="desk-tools"><Properties items={d.properties} value={property} onChange={setProperty}/>
        <span className="muted">As of {longDate(new Date())}</span></div>
      <Receivables data={d.receivables} property={property} key={'ar' + property + refresh}/>
      <Inventory data={d} property={property} key={'stock' + property}/>
    </>}</Resource>
  </div>
}

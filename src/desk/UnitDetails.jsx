import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Grid, LeaseLink, Report, money, stockNames } from './common'
import './unit-details.css'

function Occupant({ unit }) {
  if (!unit.lease_id) return unit.status === 'O' ? 'No active lease linked' : '—'
  const names = [...new Set([unit.tenant, unit.tenant_ar].filter(Boolean))]
  return names.length
    ? names.map(name => <span key={name} dir="auto">{name}</span>)
    : 'Name unavailable'
}

function unitRow(unit) {
  const params = new URLSearchParams({ unit: unit.unit_id })
  if (unit.lease_id) params.set('lease', unit.lease_id)
  return [
    <Link key="unit" to={'/inquiry?' + params}>{unit.unit_no}</Link>,
    unit.description_en || unit.description_ar || (unit.unit_class && 'Class · ' + unit.unit_class),
    <span key="status" className={'unit-state state-' + unit.status}>
      {stockNames[unit.status] || unit.status}
    </span>,
    money(unit.area_sqm),
    unit.lease_ref && <LeaseLink key="lease" row={unit}/>,
    <Occupant key="tenant" unit={unit}/>,
    unit.floor_level,
    unit.bedrooms,
  ]
}

function UnitTable({ items, scope }) {
  const [status, setStatus] = useState('')
  const units = 'bedrooms' in scope ? items.filter(u => u.bedrooms === scope.bedrooms) : items
  const visible = status ? units.filter(u => u.status === status) : units
  const sold = units.filter(u => u.status === 'S').length
  return <>
    <div className="unit-filter">
      <label>Unit status
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(stockNames).map(([code, name]) =>
            <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <strong role="status">Showing {visible.length} of {units.length} units</strong>
      {sold > 0 && <small>{units.length - sold} in rental stock · {sold} sold</small>}
    </div>
    <Grid caption="Units detail"
      headers={['Unit no.', 'Description', 'Status', 'Area (m²)', 'Lease no.', 'Occupied tenant', 'Floor', 'Bedrooms']}
      rows={visible.map(unitRow)}
      empty={units.length ? 'No units match this status. Choose All statuses.' : 'No active units in this selection.'}/>
  </>
}

export default function UnitDetails({ scope, close }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  const query = new URLSearchParams({ property_id: scope.property_id })
  if ('location_code' in scope) query.set('location', scope.location_code ?? '')

  return <dialog ref={dialog} className="unit-details" aria-labelledby="unit-details-title"
    onCancel={close}>
    <header>
      <div>
        <h2 id="unit-details-title">Units detail</h2>
        <p>{scope.title}{'bedrooms' in scope && ' · Bedrooms ' + (scope.bedrooms ?? 'unspecified')}</p>
      </div>
      <button className="btn" onClick={close}>Close</button>
    </header>
    <Report path={'inventory?' + query}>
      {items => <UnitTable items={items} scope={scope}/>}
    </Report>
  </dialog>
}

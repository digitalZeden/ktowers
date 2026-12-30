import { useState } from 'react'
import { useAuth } from '../lib/useAuth'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { UnitClassSelect, CodeSelect, Fieldset, Input, Money, Notice, Pill, Resource, useAsync, useRegister, useSave } from '../components/ui'

/** The unit status codes, spelled out. Nobody new to the desk
 *  can read a letter. */
export const UNIT_STATUS = {
  V: ['Vacant', 'good'], O: ['Occupied', 'neutral'], B: ['Blocked', 'warn'],
  S: ['Sold', 'neutral'], M: ['Maintenance', 'warn'], F: ['Fit-out', 'warn'],
  P: ['Pending', 'warn'],
}

export function UnitStatus({ code }) {
  const [label, tone] = UNIT_STATUS[code] || [code, 'neutral']
  return <Pill tone={tone}>{label}</Pill>
}

export default function Units() {
  const { can } = useAuth()
  const [creating, setCreating] = useState(false)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState({ q: '', status: '' })

  const [state, retry, pager, resetPage] = useRegister('/api/v1/units', {
    q: query.q, status_code: query.status,
  })

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Units</h1>
          <p className="muted">Availability and rent by property</p>
        </div>
        {can('writeMasters') && <button className="btn primary" onClick={() => setCreating(!creating)}>
          {creating ? 'Close form' : 'New unit'}
        </button>}
      </header>
      {creating && <NewUnit />}

      <form className="toolbar" onSubmit={(e) => {
        e.preventDefault(); resetPage(); setQuery({ q, status })
      }}>
        <input value={q} onChange={(e) => setQ(e.target.value)}
               placeholder="Unit number or description" aria-label="Search" />
        <select value={status} onChange={(e) => setStatus(e.target.value)}
                aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(UNIT_STATUS).map(([c, [label]]) => (
            <option key={c} value={c}>{label}</option>
          ))}
        </select>
        <button type="submit">Search</button>
      </form>

      {pager}
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">No units match.</p>}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr>
                <th>Unit</th><th>Zone</th><th>Floor</th><th>Usage</th>
                <th className="num">Area m²</th>
                <th className="num">Rent / month</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.unit_id}>
                  <td>
                    <Link className="mono" to={`/units/${u.unit_id}`}>
                      {u.unit_no}
                    </Link>
                  </td>
                  <td>{u.zone_code || '—'}</td>
                  <td>{u.floor_level || '—'}</td>
                  <td>{u.usage_code || '—'}</td>
                  <td className="num">{u.area_sqm ?? '—'}</td>
                  <td className="num"><Money value={u.rent_monthly} /></td>
                  <td><UnitStatus code={u.status_code} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </div>
  )
}

function NewUnit() {
  const navigate = useNavigate()
  const [state, retry] = useAsync(signal => api.get('/api/v1/properties', { signal }))
  const [fields, setFields] = useState({})
  const field = key => ({
    value: fields[key] || '',
    onChange: e => setFields({ ...fields, [key]: e.target.value }),
  })
  const { save, saving, error } = useSave(async () => {
    const body = Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim()))
    const unit = await api.post('/api/v1/units', { ...body, unit_no: fields.unit_no.trim() })
    navigate(`/units/${unit.unit_id}`)
  })
  return (
    <form className="form panel" onSubmit={e => { e.preventDefault(); save() }}>
      <Notice kind="error">{error}</Notice>
      <Fieldset legend="New vacant unit" cols={3}>
        <Resource state={state} onRetry={retry}>
          {rows => <Input label="Property" as="select" required {...field('property_id')}>
            <option value="">Choose property</option>
            {rows.map(row => <option key={row.property_id} value={row.property_id}>{row.name_en}</option>)}
          </Input>}
        </Resource>
        <Input label="Unit number" required maxLength={10} {...field('unit_no')} />
        <CodeSelect label="Location" domain="unit_location" required {...field('location_code')} />
        <CodeSelect label="Usage" domain="usage_type" required {...field('usage_code')} />
        <UnitClassSelect {...field('class_code')} />
        <Input label="Floor" {...field('floor_level')} />
        <Input label="Area (m²)" type="number" min="0" step="0.01" {...field('area_sqm')} />
        <Input label="Monthly rent" type="number" min="0" step="0.01" {...field('rent_monthly')} />
        <Input label="Description" {...field('description_en')} />
        <Input label="Arabic description" dir="rtl" {...field('description_ar')} />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving || !fields.property_id}>Create unit</button>
      </div>
    </form>
  )
}

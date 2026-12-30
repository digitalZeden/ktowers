import ReportLinks from '../components/ReportLinks'
import { useAuth } from '../lib/useAuth'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import { CodeSelect, Input, useAsync, LeaseStatus, Resource, useRegister } from '../components/ui'

const STATUSES = [
  ['', 'All'],
  ['D', 'Draft'],
  ['P', 'Pending approval'],
  ['A', 'Active'],
  ['E', 'Expired'],
  ['T', 'Terminated'],
  ['C', 'Cancelled'],
]

export default function Leases() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const [props] = useAsync(()=>api.get('/api/v1/properties'))
  function filter(key,value) {
    const copy = new URLSearchParams(params)
    if (value) copy.set(key,value)
    else copy.delete(key)
    copy.delete('offset')
    setParams(copy)
  }
  const status = params.get('status') || ''
  const [search, setSearch] = useState(params.get('q') || '')
  const query = params.get('q') || ''

  const [state, retry, pager] = useRegister('/api/v1/leases', {
    property_id:params.get('property'), lease_type:params.get('type'), q: query, status_code: status, expiring_from: params.get("from"), expiring_before: params.get("until"),
  })

  function setStatus(next) {
    const copy = new URLSearchParams(params)
    copy.delete('from')
    copy.delete('until')
    if (next) copy.set('status', next)
    else copy.delete('status')
    copy.delete('offset')
    setParams(copy, { replace: true })
  }

  function submitSearch(event) {
    event.preventDefault()
    const copy = new URLSearchParams(params)
    if (search.trim()) copy.set('q', search.trim())
    else copy.delete('q')
    copy.delete('offset')
    setParams(copy, { replace: true })
  }

  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Leases</h1>
          <p className="muted">{params.has('until') ? `Expires by ${params.get('until')}` : 'Search contracts and review approvals'}</p>
        </div>
        {can('writeMasters') && <Link className="btn primary" to="/leases/new">New lease</Link>}
      </header>
      <ReportLinks names={['Contract list', 'Expired contracts', 'Expiry reminders', 'Document manager']}/>

      <div className="quick-links">
        <Input label="Property" as="select" value={params.get('property')||''} onChange={e=>filter('property',e.target.value)}>
          <option value="">All</option>
          {props.data?.map(p=><option key={p.property_id} value={p.property_id}>{p.name_en}</option>)}</Input>
        <CodeSelect label="Lease type" domain="lease_type" value={params.get('type')||''} onChange={e=>filter('type',e.target.value)}/>
      </div>
      <div className="toolbar">
        <form onSubmit={submitSearch} className="search">
          <input
            type="search"
            placeholder="Lease, tenant or unit"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search leases"
          />
          <button className="btn" type="submit">Search</button>
        </form>
        <div className="chips" role="tablist" aria-label="Filter by status">
          {STATUSES.map(([code, label]) => (
            <button
              key={code || 'all'}
              type="button"
              role="tab"
              aria-selected={status === code}
              className={`chip ${status === code ? 'on' : ''}`}
              onClick={() => setStatus(code)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {pager}
      <Resource
        state={state}
        onRetry={retry}
        empty={
          <p className="muted pad">
            No leases match. Clear the filters, or create one.
          </p>
        }
      >
        {(rows) => (
          <table className="table lease-table">
            <thead>
              <tr>
                <th>Lease</th>
                <th>Tenant</th>
                <th>Property</th>
                <th>Unit</th>
                <th>Type</th>
                <th>Commences</th>
                <th>Expires</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.lease_ref}>
                  <td data-label="Lease" className="mono">
                    <Link to={`/leases/${row.lease_ref}`}>{row.lease_ref}</Link>
                  </td>
                  <td data-label="Tenant">{row.tenant_name || row.tenant_ref}</td>
                  <td data-label="Property">{row.property_name || row.property_id}</td>
                  <td data-label="Unit">{row.unit_numbers || '—'}</td>
                  <td data-label="Type">{row.lease_type || '—'}</td>
                  <td data-label="Commences">{day(row.commencement_date)}</td>
                  <td data-label="Expires">{day(row.expiry_date)}</td>
                  <td data-label="Status"><LeaseStatus code={row.status_code} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </div>
  )
}

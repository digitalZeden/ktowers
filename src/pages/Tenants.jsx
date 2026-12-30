import { useAuth } from '../lib/useAuth'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Pill, Resource, useRegister } from '../components/ui'

export default function Tenants() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') || ''
  const [search, setSearch] = useState(query)

  const [state, retry, pager] = useRegister('/api/v1/tenants', {
    q: query,
  })

  function submit(event) {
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
          <h1>Tenants</h1>
          <p className="muted">
            Find a tenant by name, reference or ID
          </p>
        </div>
        {can('writeMasters') && <Link className="btn primary" to="/tenants/new">New tenant</Link>}
      </header>

      <form onSubmit={submit} className="search">
        <input
          type="search"
          placeholder="Name, tenant number or ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search tenants"
        />
        <button className="btn" type="submit">Search</button>
      </form>

      {pager}
      <Resource
        state={state}
        onRetry={retry}
        empty={<p className="muted pad">No tenants match that search.</p>}
      >
        {(rows) => (
          <table className="table">
            <thead>
              <tr>
                <th>Number</th><th>Name</th><th>Type</th>
                <th>Mobile</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.tenant_ref}>
                  <td className="mono">
                    <Link to={`/tenants/${row.tenant_ref}`}>{row.tenant_ref}</Link>
                  </td>
                  {/* display_name is computed server-side, so this page and a
                      report always show a tenant the same way. */}
                  <td>{row.display_name || '—'}</td>
                  <td>{row.tenant_type || '—'}</td>
                  <td className="mono">{row.mobile || '—'}</td>
                  <td>
                    <Pill tone={row.status_code === 'A' ? 'good' : 'bad'}>
                      {row.status_code === 'A' ? 'Active'
                        : row.status_code === 'B' ? 'Blacklisted' : row.status_code}
                    </Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </div>
  )
}

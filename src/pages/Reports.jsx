import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, day } from '../lib/api'
import { Money, Pill, Resource, useAsync } from '../components/ui'
import { useAuth } from '../lib/useAuth'

/**
 * The reports, on one screen.
 *
 * Each is a straight read of a view; none of them computes anything in the
 * browser. A figure worked out here and a figure worked out in the database
 * drift apart the moment one of them changes.
 */
const REPORTS = [
  ['occupancy', 'Occupancy', 'Units let and empty, by property'],
  ['expiring', 'Expiring leases', 'Running out within 90 days'],
  ['overdue', 'Past expiry', 'Still active after their expiry date'],
  ['arrears', 'Arrears', 'What is owed, by age', 'viewLeasing'],
  ['collections', 'Collections', 'Who to chase', 'viewLeasing'],
  ['documents', 'Expiring documents', 'Papers about to lapse', 'viewLeasing'],
  ['keys', 'Keys outstanding', 'Not handed back'],
]

export default function Reports() {
  const { can } = useAuth()
  const [which, setWhich] = useState('occupancy')
  return (
    <div className="page">
      <header className="page-head">
        <h1>Reports</h1>
        <p className="muted">Read straight from the database</p>
      </header>
      <ReportLinks names={['Invoice reminders', 'Expiry reminders', 'Balance reminders', 'Move-out drafts']}/>
      <nav className="tabs">
        {REPORTS.filter(([, , , permission]) => !permission || can(permission)).map(([key, label]) => (
          <button key={key} className={which === key ? 'on' : ''}
                  onClick={() => setWhich(key)}>{label}</button>
        ))}
      </nav>
      <p className="muted pad">
        {REPORTS.find(([k]) => k === which)?.[2]}
      </p>
      {which === 'occupancy' && <Occupancy />}
      {which === 'expiring' && <Expiring overdue={false} />}
      {which === 'overdue' && <Expiring overdue />}
      {which === 'arrears' && <Arrears />}
      {which === 'collections' && <Collections />}
      {which === 'documents' && <Documents />}
      {which === 'keys' && <KeysOut />}
    </div>
  )
}

function Panel({ state, retry, empty, children }) {
  return (
    <section className="panel">
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">{empty}</p>}>
        {children}
      </Resource>
    </section>
  )
}

function Occupancy() {
  const [state, retry] = useAsync(() => api.get('/api/v1/reports/occupancy'))
  return (
    <Panel state={state} retry={retry} empty="Nothing to show.">
      {(rows) => (
        <table className="table">
          <thead>
            <tr>
              <th>Property</th><th className="num">Units</th>
              <th className="num">Let</th><th className="num">Empty</th>
              <th className="num">Booked</th><th className="num">Maintenance</th>
              <th className="num">Police case</th><th className="num">Sold</th>
              <th className="num">Occupied</th><th className="num">By area</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.property_id}>
                <td>{r.property_name}</td>
                <td className="num">{r.total_units}</td>
                <td className="num">{r.occupied}</td>
                <td className="num">{r.vacant}</td>
                <td className="num">{r.booked}</td>
                <td className="num">{r.maintenance}</td>
                <td className="num">{r.police_case}</td>
                <td className="num">{r.sold}</td>
                <td className="num">
                  {r.occupancy_pct == null ? '—' : `${r.occupancy_pct}%`}
                </td>
                <td className="num">
                  {r.area_occupancy_pct == null
                    ? '—'
                    : `${r.area_occupancy_pct}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

/**
 * `days_remaining` goes negative past expiry, so "expiring" and "already
 * expired" are two different questions and the API answers them separately.
 */
function Expiring({ overdue }) {
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/reports/expiring-leases?${
      overdue ? 'overdue=true' : 'within_days=90'}`), [overdue])
  return (
    <Panel state={state} retry={retry}
      empty={overdue ? 'Nothing is past its expiry date.'
        : 'Nothing expires in the next 90 days.'}>
      {(rows) => (
        <table className="table">
          <thead>
            <tr>
              <th>Lease</th><th>Tenant</th><th>Expires</th>
              <th className="num">Days</th>
              <th className="num">Annual rent</th>
              <th className="num">Units</th><th>Mobile</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.lease_id}>
                <td>
                  <Link className="mono" to={`/leases/${r.lease_ref}`}>
                    {r.lease_ref}
                  </Link>
                </td>
                <td>{r.tenant_name || r.tenant_ref}</td>
                <td>{day(r.expiry_date)}</td>
                <td className={`num ${r.days_remaining < 0 ? 'bad' : ''}`}>
                  {r.days_remaining}
                </td>
                <td className="num"><Money value={r.annual_rent} /></td>
                <td className="num">{r.units_held}</td>
                <td>{r.mobile || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

function Arrears() {
  const [state, retry] = useAsync(() => api.get('/api/v1/reports/ar-aging'))
  return (
    <Panel state={state} retry={retry} empty="Nothing outstanding.">
      {(rows) => {
        const keys = Object.keys(rows[0] ?? {})
        return (
          <table className="table compact">
            <thead>
              <tr>{keys.map((k) => (
                <th key={k} className={typeof rows[0][k] === 'string'
                  && !Number.isNaN(Number(rows[0][k])) ? 'num' : ''}>
                  {k.replace(/_/g, ' ')}
                </th>
              ))}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {keys.map((k) => (
                    <td key={k}>
                      {k.includes('amount') || k.includes('total')
                        || k.includes('outstanding') || k.includes('bucket')
                        ? <Money value={r[k]} />
                        : String(r[k] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )
      }}
    </Panel>
  )
}

function Collections() {
  const [state, retry] = useAsync(() => api.get('/api/v1/reports/collections'))
  return (
    <Panel state={state} retry={retry} empty="Nobody to chase.">
      {(rows) => {
        const keys = Object.keys(rows[0] ?? {})
        return (
          <table className="table compact">
            <thead>
              <tr>{keys.map((k) => (
                <th key={k}>{k.replace(/_/g, ' ')}</th>
              ))}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {keys.map((k) => (
                    <td key={k}>
                      {k.includes('amount') || k.includes('outstanding')
                        ? <Money value={r[k]} />
                        : String(r[k] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )
      }}
    </Panel>
  )
}

function Documents() {
  const [state, retry] = useAsync(
    () => api.get('/api/v1/reports/documents-expiring'))
  return (
    <Panel state={state} retry={retry} empty="Nothing lapses soon.">
      {(rows) => (
        <table className="table">
          <thead>
            <tr><th>Type</th><th>Title</th><th>Expires</th>
                <th className="num">Days</th><th>Lease</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id ?? i}>
                <td>{r.document_type}</td>
                <td>{r.title}</td>
                <td>{day(r.expiry_date)}</td>
                <td className="num">{r.days_remaining ?? '—'}</td>
                <td className="mono">{r.lease_ref ?? r.lease_id ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

function KeysOut() {
  const [state, retry] = useAsync(
    () => api.get('/api/v1/reports/keys-outstanding'))
  return (
    <Panel state={state} retry={retry} empty="Every key is back.">
      {(rows) => (
        <table className="table">
          <thead>
            <tr><th>Unit</th><th>Held by</th><th>Since</th>
                <th className="num">Days</th><th className="num">Keys</th>
                <th>Purpose</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="mono">{r.unit_no}</td>
                <td>{r.to_holder}</td>
                <td>{day(r.handed_at)}</td>
                <td className="num">
                  {r.days_out > 30
                    ? <Pill tone="warn">{r.days_out}</Pill>
                    : r.days_out}
                </td>
                <td className="num">{r.no_of_keys}</td>
                <td>{r.purpose || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

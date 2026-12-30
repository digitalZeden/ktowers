import { Link } from 'react-router-dom'
import { api, day } from '../lib/api'
import { Money, Resource, useAsync } from '../components/ui'
import { useAuth } from '../lib/useAuth'
import LeaseOverview from '../desk/LeaseOverview'

/**
 * What the estate looks like this morning.
 *
 * Every figure comes from `/api/v1/reports/overview`, which computes all of
 * them in SQL in one call. Adding them up in the browser would let this page
 * and the reports disagree, which is how a dashboard stops being trusted.
 *
 * The field names here were read off the running API, not guessed.
 */
export default function Dashboard() {
  const { can } = useAuth()
  const [state, retry] = useAsync(() => api.get('/api/v1/reports/overview'))

  function expiryLink(date, overdue) {
    const boundary = new Date(date)
    boundary.setUTCDate(boundary.getUTCDate() + (overdue ? -1 : 90))
    const from = overdue ? '' : `&from=${date}`
    return `/leases?status=A${from}&until=${boundary.toISOString().slice(0, 10)}`
  }
  return (
    <div className="page dash">
      {can('viewLeasing') ? <LeaseOverview /> : <header className="page-head"><h1>Dashboard</h1>
      </header>}

      <h2 className="section-title">Today in this system</h2>
      <p className="muted small">Counted from the records kept here. Receivables start at zero and grow once invoices are raised here.</p>
      <Resource state={state} onRetry={retry}>
        {(d) => (
          <>
            <section className="tiles">
              <Tile
                label="Occupied units"
                value={`${d.occupied_units ?? 0} / ${d.units ?? 0}`}
                sub={`${d.occupancy_pct ?? 0}% of every active unit`}
                to="/units"
              />
              <Tile
                label="Active leases"
                value={d.active_leases ?? 0}
                sub={`${d.expiring_90d ?? 0} expiring within 90 days`}
                to="/leases?status=A"
              />
              {can('viewLeasing') && <Tile
                label="Receivables"
                value={<Money value={d.receivables} />}
                sub={`${d.tenants_in_arrears ?? 0} tenants in arrears`}
                tone={Number(d.receivables) > 0 ? 'warn' : undefined}
              />}
              <Tile
                label="Parking free"
                value={d.parking_vacant ?? 0}
                sub="bays available"
                to="/parking"
              />
            </section>

            <section className="tiles">
              <Tile label="Tenants" value={d.active_tenants ?? 0} sub="active"
                    to="/tenants" />
              <Tile label="Keys out" value={d.keys_outstanding ?? 0}
                    sub="not returned" />
              <Tile label="Documents expiring" value={d.documents_expiring ?? 0}
                    sub="within 60 days" />
              <Tile label="Already overdue" value={d.overdue_expiry ?? 0}
                    sub="leases past expiry" to={expiryLink(d.as_at, true)}
                    tone={Number(d.overdue_expiry) > 0 ? 'warn' : undefined} />
            </section>

            <p className="muted small">As at {day(d.as_at)}</p>

            <div className="two-col">
              <Panel title="Leases expiring soon" to={expiryLink(d.as_at, false)}>
                <ExpiringLeases />
              </Panel>
              <Panel title="Keys not returned">
                <KeysOutstanding />
              </Panel>
            </div>
          </>
        )}
      </Resource>
    </div>
  )
}

function Tile({ label, value, sub, to, tone }) {
  const body = (
    <>
      <span className="tile-label">{label}</span>
      <strong className={`tile-value ${tone || ''}`}>{value}</strong>
      <span className="tile-sub muted">{sub}</span>
    </>
  )
  return to ? <Link className="tile" to={to}>{body}</Link>
            : <div className="tile">{body}</div>
}

function Panel({ title, to, children }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{title}</h2>
        {to ? <Link className="link" to={to}>See all</Link> : null}
      </header>
      {children}
    </section>
  )
}

function ExpiringLeases() {
  const [state, retry] = useAsync(() =>
    api.get('/api/v1/reports/expiring-leases?within_days=90'))
  return (
    <Resource state={state} onRetry={retry}
      empty={<p className="muted pad">No leases expire in the next 90 days.</p>}>
      {(rows) => (
        <table className="table compact">
          <thead>
            <tr><th>Lease</th><th>Tenant</th><th>Expires</th><th className="num">Days</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 8).map((r) => (
              <tr key={r.lease_ref}>
                <td className="mono">
                  <Link to={`/leases/${r.lease_ref}`}>{r.lease_ref}</Link>
                </td>
                <td>{r.tenant_name}</td>
                <td>{day(r.expiry_date)}</td>
                <td className="num">{r.days_remaining}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Resource>
  )
}

function KeysOutstanding() {
  const [state, retry] = useAsync(() => api.get('/api/v1/reports/keys-outstanding'))
  return (
    <Resource state={state} onRetry={retry}
      empty={<p className="muted pad">Every key has come back.</p>}>
      {(rows) => (
        <table className="table compact">
          <thead>
            <tr><th>Unit</th><th>Held by</th><th>Since</th><th className="num">Days</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 8).map((r) => (
              <tr key={r.id}>
                <td>{r.unit_no}</td>
                <td>{r.to_holder}</td>
                <td>{day(r.handed_at)}</td>
                <td className="num">{r.days_out}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Resource>
  )
}

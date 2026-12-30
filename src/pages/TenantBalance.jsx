import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import { Money, Pill, Resource, useAsync } from '../components/ui'

/**
 * Tenant balance.
 *
 * This is the screen somebody has open while a tenant is on the phone, so it
 * is one request: the account, the aged bands, every invoice and what is held
 * on deposit arrive together rather than as three spinners in a row.
 *
 * **Deposits are shown apart from arrears, never netted against them.** A
 * tenant who owes 12,000 and has 5,000 on deposit owes 12,000; the 5,000 is
 * theirs, held, and comes back at move-out. Showing 7,000 would be telling
 * them something untrue.
 */
export default function TenantBalance() {
  const [params] = useSearchParams()
  const [ref, setRef] = useState(params.get('tenant') || '')
  const [lookup, setLookup] = useState(params.get('tenant') || '')
  const [state, retry] = useAsync(
    () => (lookup
      ? api.get(`/api/v1/reports/tenant-balance/${encodeURIComponent(lookup)}`)
      : Promise.resolve(null)),
    [lookup])

  return (
    <div className="page">
      <header className="page-head">
        <h1>Tenant balance</h1>
        <p className="muted">What a tenant was billed, has paid and still owes</p>
      </header>
      <ReportLinks names={['Tenant statement', 'Deposit summary', 'Collection plans']}/>

      <form className="toolbar" onSubmit={(e) => {
        e.preventDefault(); setLookup(ref.trim())
      }}>
        <input value={ref} onChange={(e) => setRef(e.target.value)}
               placeholder="Tenant reference, e.g. 0000007261"
               aria-label="Tenant reference" />
        <button type="submit" disabled={!ref.trim()}>Look up</button>
      </form>

      {!lookup
        ? <p className="muted pad">Enter a tenant reference.</p>
        : (
          <Resource state={state} onRetry={retry}>
            {(account) => <Account account={account} />}
          </Resource>
        )}
    </div>
  )
}

function Account({ account }) {
  const aging = account.aging || {}
  return (
    <div className="stack">
      <header className="page-head row">
        <div>
          <h2>{account.tenant_name}</h2>
          <p className="muted">
            <span className="mono">{account.tenant_ref}</span>
            {account.mobile ? ` · ${account.mobile}` : ''}
          </p>
        </div>
        <Pill tone={account.status_code === 'A' ? 'good' : 'neutral'}>
          {account.status_code === 'A' ? 'Active' : account.status_code}
        </Pill>
      </header>

      <section className="tiles">
        <div className="tile">
          <span className="tile-label">Invoiced</span>
          <strong className="tile-value"><Money value={account.invoiced} /></strong>
        </div>
        <div className="tile">
          <span className="tile-label">Paid</span>
          <strong className="tile-value"><Money value={account.paid} /></strong>
        </div>
        <div className="tile">
          <span className="tile-label">Outstanding</span>
          <strong className={`tile-value ${
            Number(account.outstanding) > 0 ? 'warn' : ''}`}>
            <Money value={account.outstanding} />
          </strong>
          <span className="tile-sub muted">still to pay</span>
        </div>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Aged</h2></header>
        <p className="muted small pad">
          By the days since each invoice was raised.
        </p>
        <table className="table compact">
          <thead>
            <tr>
              <th className="num">0–30</th><th className="num">31–91</th>
              <th className="num">92–182</th><th className="num">183–363</th>
              <th className="num">364+</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="num"><Money value={aging.band_0_30} /></td>
              <td className="num"><Money value={aging.band_31_91} /></td>
              <td className="num"><Money value={aging.band_92_182} /></td>
              <td className="num"><Money value={aging.band_183_363} /></td>
              <td className="num"><Money value={aging.band_364_plus} /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="panel">
        <header className="panel-head"><h2>Held on deposit</h2></header>
        {(account.deposits || []).length === 0
          ? <p className="muted pad">Nothing held.</p>
          : (
            <>
              <p className="muted small pad">
                This is the tenant&rsquo;s money, not income.
                It is not subtracted from what they owe.
              </p>
              <table className="table compact">
                <thead>
                  <tr><th>Kind</th><th className="num">Taken</th>
                      <th className="num">Still owed back</th></tr>
                </thead>
                <tbody>
                  {account.deposits.map((d) => (
                    <tr key={d.kind}>
                      <td>{d.kind}</td>
                      <td className="num"><Money value={d.amount} /></td>
                      <td className="num"><Money value={d.outstanding} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>Invoices ({(account.invoices || []).length})</h2>
        </header>
        {(account.invoices || []).length === 0
          ? <p className="muted pad">Nothing invoiced.</p>
          : (
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th><th>Lease</th><th>Issued</th><th>Due</th>
                  <th className="num">Total</th><th className="num">Paid</th>
                  <th className="num">Credited</th>
                  <th className="num">Outstanding</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {account.invoices.map((i) => (
                  <tr key={i.invoice_id}>
                    <td>
                      <Link className="mono" to={`/invoices/${i.invoice_id}`}>
                        {i.invoice_no}
                      </Link>
                    </td>
                    <td className="mono">{i.lease_ref || '—'}</td>
                    <td>{day(i.issue_date)}</td>
                    <td>{day(i.due_date)}</td>
                    <td className="num"><Money value={i.total} /></td>
                    <td className="num"><Money value={i.paid_amount} /></td>
                    <td className="num"><Money value={i.credited_amount} /></td>
                    <td className={`num ${
                      Number(i.outstanding) > 0 ? 'warn' : ''}`}>
                      <Money value={i.outstanding} />
                    </td>
                    <td>{i.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </div>
  )
}

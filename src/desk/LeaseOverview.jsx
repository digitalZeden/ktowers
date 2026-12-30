import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, sar } from '../lib/api'
import { Resource, useAsync } from '../components/ui'
import { Icon } from './icons'
import { BANDS, Card, Donut, Legend, Meter, Scope, Source, bandColour, clock, longDate, monthName, share, short, whole } from './overviewParts'
import './overview.css'

const pct = value => value == null ? '—' : Number(value).toFixed(2) + '%'
const GOLD = 'var(--gold)', BLUE = 'var(--days-30)', ORANGE = 'var(--days-90)'
const isoDay = days => new Date(Date.now() + 3 * 3600e3 + days * 864e5).toISOString().slice(0, 10)
const EXPIRING = () => `/leases?status=A&from=${isoDay(0)}&until=${isoDay(90)}`

function TillToDate({ d }) {
  const t = d.till_to_date
  const box = (label, value, leases, dark) => <div className={dark ? 'ld-box dark' : 'ld-box'}><span>{label}</span>
    <strong>{sar(value)}<small>SAR</small></strong>{leases != null && <em>{whole(leases)} leases with a balance</em>}</div>
  return <Card title="Account Receivable — Till to Date" icon="wallet" side={<span className="ld-soft">Calculated {clock(d.built_at)}</span>}>
    <div className="ld-row">
      <Donut label="Receivable by lease status" centre={short(t.total)} caption="SAR" slices={[
        { name: 'Active leases', value: Number(t.active), colour: GOLD }, { name: 'Ended leases', value: Number(t.terminated), colour: ORANGE }]} />
      <div className="ld-boxes">{box('Active leases', t.active, t.active_leases)}{box('Ended leases', t.terminated, t.terminated_leases)}{box('Total', t.total, null, true)}</div>
    </div>
  </Card>
}

function Units({ units }) {
  const { total, areas } = units
  return <Card title="Location Wise Units Status" icon="door" note={'Rental units, excluding sold units' + (areas.length ? ' and properties let by area' : '')} flush>
    <div className="ld-body ld-row">
      <Donut label="Units occupied, vacant and other" centre={share(Number(total.occupancy_pct))} caption="Occupancy" slices={unitSlices(total)} />
      <Legend slices={unitSlices(total)} />
    </div>
    <div className="ld-scroll"><table className="ld-table">
      <thead><tr><th>Location</th><th className="n">Occupied</th><th className="n">Vacant</th><th className="n">Other</th><th className="n">Total</th><th className="n">Occupied %</th></tr></thead>
      <tbody>{[...units.rows, total].map(r => <tr key={r.id ?? 'total'} className={r === total ? 'grand' : ''}><th scope="row">{r.name}</th>
        <td className="n">{r.occupied}</td><td className="n">{r.vacant}</td><td className="n">{r.other}</td><td className="n">{r.total}</td><td className="n">{pct(r.occupancy_pct)}</td></tr>)}</tbody>
    </table></div>
    <div className="ld-body ld-small">
      <p>Other = booked {total.booked}, under maintenance {total.maintenance}, police case {total.police_case}, other {total.unnamed}</p>
      <p>Sold units, not counted above: {units.sold}</p>
      {areas.map(p => {
        const rate = Number(p.total_area) ? 100 * p.occupied_area / p.total_area : null
        return <div className="ld-area" key={p.id}><div><b>{p.name}, by area</b><span>{pct(rate)}</span></div><Meter value={rate} label={`${p.name}: area occupied ${pct(rate)}`} />
          <p>{sar(p.occupied_area)} m² occupied of {sar(p.total_area)} m²</p></div>
      })}
    </div>
  </Card>
}
const unitSlices = total => [{ name: 'Occupied', value: total.occupied, colour: GOLD }, { name: 'Vacant', value: total.vacant, colour: BLUE }, { name: 'Other', value: total.other, colour: ORANGE }]

function Kpi({ icon, tone, label, value, unit, meter, to, children }) {
  const inside = <><span className="ld-kpi-head"><i className={tone}><Icon name={icon} size={17} /></i>{label}</span>
    <strong>{value}{unit && <small>{unit}</small>}</strong>{meter != null && <Meter value={meter} label={`${label}: ${share(meter)}`} />}<span className="ld-sub">{children}</span></>
  return to ? <Link className="ld-card ld-kpi" to={to}>{inside}</Link> : <div className="ld-card ld-kpi">{inside}</div>
}
function Kpis({ d, month }) {
  const { leases, units: { total, sold } } = d
  return <div className="ld-kpis">
    <Kpi icon="lease" label="Active leases" value={whole(leases.active)} to="/leases?status=A">of {whole(leases.total)} leases on record</Kpi>
    <Kpi icon="percent" tone="blue" label="Occupancy" value={Number(total.occupancy_pct ?? 0).toFixed(1)} unit="%" meter={Number(total.occupancy_pct)}>{total.occupied} of {total.total} lettable units occupied</Kpi>
    <Kpi icon="people" tone="amber" label="Tenants with a balance" value={whole(d.tenants_owing.active)} to="/ageing">{whole(d.tenants_owing.all)} including ended leases</Kpi>
    <Kpi icon="calendar" tone="amber" label="Expiring within 90 days" value={whole(leases.expiring)} to={EXPIRING()}>
      {leases.past_expiry > 0 ? <b className="ld-badge"><Icon name="alert" size={13} />{leases.past_expiry} active but past expiry</b> : 'in the next 90 days'}</Kpi>
    <Kpi icon="trend" tone="green" label="Collected this month" value={whole(month.collected)} unit="SAR" meter={month.rate}>of {whole(month.invoiced)} invoiced ({share(month.rate)})</Kpi>
    <Kpi icon="door" label="Vacant units" value={total.vacant} to="/units">{total.total} lettable units, {sold} sold</Kpi>
  </div>
}

function Ageing({ d }) {
  const { ageing, scope } = d
  const slices = BANDS.map(([key, name, hint]) => ({ name, hint, value: Number(ageing.bands[key]), colour: bandColour(key) }))
  const positive = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0)
  return <Card title="AR Aging - receivables by age" icon="hourglass" side={<Link to={'/ageing?scope=' + scope}>Open AR aging</Link>}>
    <div className="ld-grand"><div><span>Grand total ({scope === 'active' ? 'Active' : 'All'})</span><strong>{whole(ageing.total)}<small>SAR</small></strong></div>
      <div className="end"><span>Received, not matched to an invoice: <b className="good">{whole(ageing.unmatched)}</b></span></div></div>
    <div className="ld-row">
      <Donut label="Receivables by age" centre={short(ageing.total)} caption="SAR" slices={slices} />
      <div className="ld-grow"><div className="ld-stack" aria-hidden="true">{slices.filter(s => s.value > 0).map(s => <i key={s.name} style={{ flexBasis: `${100 * s.value / positive}%`, background: s.colour }} />)}</div>
        <Legend slices={slices} /></div>
    </div>
    <p className="ld-small">Unpaid invoices by age. Money not yet matched to an invoice is not taken off.</p>
  </Card>
}

function Collection({ months, month }) {
  const highest = Math.max(1, ...months.flatMap(m => [Number(m.invoiced), Number(m.collected)]))
  const slices = [{ name: 'Collected', value: month.collected, colour: GOLD }, { name: 'Uncollected', value: Math.max(0, month.invoiced - month.collected), colour: BLUE }]
  return <Card title="Invoiced vs collected (last 6 months)" icon="trend">
    <div className="ld-row"><Donut label="Collected of what was invoiced this month" centre={month.invoiced > 0 ? share(month.rate) : '—'} caption={month.invoiced > 0 ? 'Collection rate' : 'No invoices yet'} slices={month.invoiced > 0 ? slices : []} /><Legend slices={slices} /></div>
    <p className="ld-key"><span><i style={{ background: 'var(--sand)' }} />Invoiced</span><span><i style={{ background: GOLD }} />Collected</span></p>
    <div className="ld-chart">{months.map((m, i) => <div key={m.month} className={i === months.length - 1 ? 'now' : ''}
      title={`${m.month}: invoiced ${sar(m.invoiced)}, collected ${sar(m.collected)}`}>
      <div className="ld-bars"><i className="inv" style={{ height: `${100 * m.invoiced / highest}%` }} /><i className="col" style={{ height: `${100 * m.collected / highest}%` }} /></div>
      <b>{monthName(m.month)}</b><small aria-label={`collected ${whole(m.collected)}`}>{short(m.collected)}</small></div>)}</div>
  </Card>
}

function Debtors({ d }) {
  return <Card title="Top 10 debtors" icon="trophy" side={<Link to={'/ageing?scope=' + d.scope}>View all</Link>} flush>
    <div className="ld-scroll"><table className="ld-table"><thead><tr><th>#</th><th>Tenant</th><th className="n">Units</th><th className="n">Outstanding</th></tr></thead>
      <tbody>{!d.debtors.length && <tr><td colSpan="4" className="ld-soft">No open balances.</td></tr>}{d.debtors.map((r, i) => <tr key={r.tenant_ref}><td className="ld-soft">{i + 1}</td>
        <td><Person row={r} to={'/tenants/' + r.tenant_ref} /><small>{r.tenant_ref}</small></td><td className="n">{r.units}</td><td className="n"><b>{whole(r.total)}</b></td></tr>)}</tbody></table></div>
  </Card>
}
export function Person({ row, to }) {
  const name = row.name_en || row.name_ar || row.tenant_ref
  return <Link className="ld-name" to={to}>{name}</Link>
}

function Expiring({ rows }) {
  return <Card title="Leases expiring soon" icon="calendar" side={<Link to={EXPIRING()}>View all</Link>} flush>
    <div className="ld-scroll"><table className="ld-table"><thead><tr><th>Tenant</th><th>Expiry</th><th className="n">Annual rent</th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.lease_ref}><td><Person row={r} to={'/leases/' + r.lease_ref} />
        <small>{[r.lease_ref, r.unit_no && r.unit_no + (r.units > 1 ? ` +${r.units - 1}` : ''), r.property].filter(Boolean).join(' · ')}</small></td>
        <td><span className="ld-date">{longDate(r.expiry_date)}</span><b className={r.days_left <= 30 ? 'ld-badge' : 'ld-badge amber'}>{r.days_left} days left</b></td>
        <td className="n">{r.annual_rent == null ? '—' : whole(r.annual_rent)}</td></tr>)}</tbody></table></div>
  </Card>
}

/** The first page after signing in. */
export default function LeaseOverview() {
  const [scope, setScope] = useState('active')
  const [state, retry] = useAsync(signal => api.get('/api/v1/desk/overview?scope=' + scope, { signal }), [scope])
  const d = state.data
  return <div className="lease-dash">
    <header className="ld-head"><div><h1>Dashboard</h1><p>{d ? <Source d={d} /> : 'Leases, units and money'}</p></div>
      <div className="ld-tools"><Scope scope={scope} setScope={setScope} /><button type="button" className="ld-refresh" onClick={retry}><Icon name="refresh" size={16} />Refresh</button></div></header>
    <Resource state={state} onRetry={retry}>{d => {
      const last = d.months.at(-1) ?? { invoiced: 0, collected: 0 }
      const month = { invoiced: Number(last.invoiced), collected: Number(last.collected) }
      month.rate = month.invoiced > 0 ? 100 * month.collected / month.invoiced : 0
      return <div className="ld-cards">
        {!d.has_money && <p className="ld-card ld-body ld-small" role="status">No invoices have been raised in this system yet, so receivables and collections are 0.</p>}
        {!d.units.total.total && !d.units.areas.length && !d.units.sold && <p className="ld-card ld-body ld-small" role="status">There are no units yet. Add your <Link to="/properties">properties</Link> and then their <Link to="/units">units</Link>.</p>}
        <TillToDate d={d} />
        <Units units={d.units} />
        <Kpis d={d} month={month} />
        <div className="ld-pair"><Ageing d={d} /><Collection months={d.months} month={month} /></div>
        <div className="ld-pair"><Debtors d={d} /><Expiring rows={d.expiring} /></div>
      </div>
    }}</Resource>
  </div>
}

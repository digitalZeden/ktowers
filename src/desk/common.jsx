import { Link, NavLink, useNavigate } from 'react-router-dom'
import { api, sar } from '../lib/api'
import { Resource, useAsync } from '../components/ui'
import './desk.css'

export const statusNames = { A: 'Active', E: 'Expired', T: 'Terminated', D: 'Draft', P: 'Pending', C: 'Cancelled' }
export const stockNames = { O: 'Occupied', V: 'Vacant', M: 'Maintenance', B: 'Booked', P: 'Police case', F: 'Fixed renovation', S: 'Sold' }
export const percent = (part, whole) => whole ? (100 * part / whole).toFixed(2) + '%' : '—'
export const money = value => value == null ? '—' : sar(value)

export function useDesk(path) {
  return useAsync(signal => api.get('/api/v1/desk/' + path, { signal }), [path])
}

export function DeskHeader({ title, refresh, children, arabic = false }) {
  const navigate = useNavigate()
  const back = () => window.history.state?.idx > 0 ? navigate(-1) : navigate("/")
  const tr = (en, ar) => arabic ? ar : en
  return <>
    <header className="desk-head">
      <div><span className="desk-tag">{tr('Leasing', 'التأجير')}</span><h1>{title}</h1></div>
      <div className="actions no-print">{children}
        <button className="btn" onClick={back}>{tr('Back', 'رجوع')}</button>
        <button className="btn" onClick={refresh}>{tr('Refresh', 'تحديث')}</button>
        <button className="btn primary" onClick={() => window.print()}>{tr('Print', 'طباعة')}</button>
      </div>
    </header>
    <nav className="desk-nav no-print" aria-label="Leasing screens">
      <NavLink to="/leasing-dashboard">{tr('Leasing dashboard', 'لوحة التأجير')}</NavLink>
      <NavLink to="/inquiry">{tr('Unit / lease inquiry', 'استعلام الوحدة والعقد')}</NavLink>
      <NavLink to="/lease-gender">{tr('Leases by gender', 'العقود حسب الجنس')}</NavLink>
    </nav>
  </>
}

export function Panel({ title, actions, children, className = '' }) {
  return <section className={'desk-panel ' + className}>
    <header><h2>{title}</h2>{actions}</header>{children}
  </section>
}

export function Grid({ headers, rows, foot, empty = 'No matching records.', caption }) {
  return <div className="desk-scroll">
    <table className="desk-table" aria-label={caption}>
      <thead><tr>{headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v ?? '—'}</td>)}</tr>) :
        <tr><td colSpan={headers.length} className="desk-empty">{empty}</td></tr>}</tbody>
      {foot && <tfoot><tr>{foot.map((v, i) => <td key={i}>{v}</td>)}</tr></tfoot>}
    </table>
  </div>
}

export function Properties({ items, value, onChange }) {
  return <label>Property <select value={value} onChange={e => onChange(e.target.value)}>
    <option value="">All properties</option>
    {items.map(p => <option key={p.property_id} value={p.property_id}>{p.name}</option>)}
  </select></label>
}

export function LeaseLink({ row }) {
  return <Link to={'/leases/' + row.lease_ref}>{row.lease_ref}</Link>
}

export function Report({ path, children }) {
  const [state, reload] = useDesk(path)
  return <Resource state={state} onRetry={reload}>{children}</Resource>
}

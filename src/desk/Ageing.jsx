import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, sar } from '../lib/api'
import { Input, Resource, useAsync } from '../components/ui'
import { BANDS, Scope, Source } from './overviewParts'
import { Person } from './LeaseOverview'
import './overview.css'

/** Every balance behind the dashboard's ageing card, so its total can be checked. */
export default function Ageing() {
  const [params, setParams] = useSearchParams()
  const scope = params.get('scope') === 'all' ? 'all' : 'active'
  const [state, retry] = useAsync(signal => api.get('/api/v1/desk/ageing?scope=' + scope, { signal }), [scope])
  return <div className="page dash"><div className="lease-dash">
    <header className="ld-head"><div><h1>AR aging</h1><p>{state.data ? <Source d={state.data} /> : 'Receivables by age'}</p></div>
      <div className="ld-tools"><Scope scope={scope} setScope={s => setParams({ scope: s })} /><Link className="ld-refresh" to="/">Dashboard</Link></div></header>
    <Resource state={state} onRetry={retry}>{d => <div className="ld-cards"><List d={d} /></div>}</Resource>
  </div></div>
}
function List({ d }) {
  const [find, setFind] = useState('')
  const rows = useMemo(() => {
    const words = find.trim().toLowerCase()
    return words ? d.tenants.filter(t => [t.tenant_ref, t.name_en, t.name_ar].some(v => v?.toLowerCase().includes(words))) : d.tenants
  }, [d, find])
  return <section className="ld-card"><div className="ld-body"><Input label="Find a tenant by name or number" type="search" value={find} onChange={e => setFind(e.target.value)} />
    <p className="ld-small" role="status">{rows.length} of {d.tenants.length} tenants with an open balance</p></div>
    <div className="ld-scroll"><table className="ld-table"><thead><tr><th>#</th><th>Tenant</th><th className="n">Units</th>{BANDS.map(([k, name, hint]) => <th key={k} className="n" title={hint}>{name}</th>)}<th className="n">Total, SAR</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={r.tenant_ref}><td className="ld-soft">{i + 1}</td><td><Person row={r} to={'/tenants/' + r.tenant_ref} /><small>{r.tenant_ref}</small></td>
        <td className="n">{r.units}</td>{BANDS.map(([k]) => <td key={k} className="n">{Number(r[k]) ? sar(r[k]) : '—'}</td>)}<td className={Number(r.total) < 0 ? 'n good' : 'n'}><b>{sar(r.total)}</b></td></tr>)}
        {!find.trim() && <tr className="grand"><td /><th scope="row">Grand total</th><td />{BANDS.map(([k]) => <td key={k} className="n">{sar(d.bands[k])}</td>)}<td className="n">{sar(d.total)}</td></tr>}</tbody></table></div></section>
}

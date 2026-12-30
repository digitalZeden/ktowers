import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { Fieldset, Input, Notice, Resource, refreshCodes, useAsync, useSave } from '../components/ui'

const extra = ['lease_term_type','blade_sign','service_charge_cap','supplier_category','collector','unit_location','maint_location','nationality']
const empty = {code:'', name_en:'', name_ar:'', sort:0}

export default function CodeSets() {
  const [state,retry] = useAsync(()=>api.get('/api/v1/codes'))
  const [domain,setDomain] = useState('lease_type')
  return <div className="page stack">
    <h1>Code sets</h1>
    <Link to="/registers?name=Payment%20scheme%20lines">Payment plans and their payments</Link>
    <Resource state={state} onRetry={retry}>{data=><>
      <Input label="Domain" as="select" value={domain} onChange={e=>setDomain(e.target.value)}>
        {[...new Set([...Object.keys(data),...extra])].sort().map(k=>
          <option key={k} value={k}>{k.replaceAll('_',' ')} ({data[k]?.length || 0})</option>)}
      </Input>
      <Codes key={domain} domain={domain} rows={data[domain] || []} onSaved={retry}/>
    </>}</Resource>
  </div>
}

function Codes({domain,rows,onSaved}) {
  const {can} = useAuth()
  const admin = can('administerUsers')
  const [find,setFind] = useState('')
  const [form,setForm] = useState(empty)
  const {save,saving,error} = useSave(async()=>{
    await api.put('/api/v1/codes/'+domain,form)
    refreshCodes(domain)
    onSaved()
  })
  return <>
    <Input type="search" label="Find code, English or Arabic name" value={find} onChange={e=>setFind(e.target.value)}/>
    {admin && <form className="form panel" onSubmit={e=>{e.preventDefault();save()}}>
      <Fieldset legend="Edit labels or add a reference" cols={4}>
        {Object.keys(empty).map(k=><Input key={k} label={k.replace('_',' ')} required={k!=='name_ar'}
          type={k==='sort'?'number':'text'} value={form[k]??''} onChange={e=>setForm({...form,[k]:e.target.value})}/>)}
      </Fieldset>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row"><button disabled={saving}>Save code</button>
        <button type="button" className="ghost" onClick={()=>setForm(empty)}>Clear</button></div>
    </form>}
    <table className="table"><thead><tr><th>Code</th><th>English</th><th>Arabic</th><th>Sort</th></tr></thead>
      <tbody>{rows.filter(r=>[r.code,r.name_en,r.name_ar].join(' ').toLowerCase().includes(find.toLowerCase()))
        .map(r=><tr key={r.code}><td>{admin?<button className="link" onClick={()=>setForm(r)}>{r.code}</button>:r.code}</td>
          <td>{r.name_en}</td><td dir="rtl">{r.name_ar}</td><td>{r.sort}</td></tr>)}</tbody></table>
  </>
}

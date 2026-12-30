import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, sar } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { Fieldset, Input, Notice, Resource, useAsync } from '../components/ui'
import { downloadBlob } from '../components/Attachments'
import Collections from '../components/Collections'
import SelectedCharges from '../components/SelectedCharges'

import {hijri} from '../lib/dates'
const moneyFields = ['annual_rent','outstanding','amount','vat_amount','total','debit','credit','held']
const label = key => key.replaceAll('_',' ')

function cell(k,v,row) {
  if (v == null) return '—'
  if (k==='lease_ref') return <Link to={`/leases/${v}${row.document_id ? '#documents' : ''}`}>{v}</Link>
  if (k==='invoice_id') return <Link to={'/invoices/'+v}>{v}</Link>
  if (moneyFields.includes(k)) return sar(v)
  if (/^\d{4}-\d\d-\d\d$/.test(v)) return <>{v}<br/><small>{hijri(v)}</small></>
  return String(v)
}

function exportRows(name,columns,rows) {
  function csv(value) {
    const s = String(value ?? '')
    const safe = /^[\s]*[=+@-]/.test(s) && typeof value !== 'number' ? "'"+s : s
    return '"'+safe.replaceAll('"','""')+'"'
  }
  const data = [columns,...rows.map(row=>columns.map(k=>row[k]))]
  downloadBlob(new Blob(['\ufeff'+data.map(row=>row.map(csv).join(',')).join('\r\n')],{type:'text/csv'}),name+'.csv')
}

export default function Registers() {
  const [params,setParams] = useSearchParams()
  const [catalogue,reload] = useAsync(()=>api.get('/api/v1/registers'))
  const name = params.get('name') || 'Property occupancy status'
  const lease = params.get('lease') || ''
  const [q,setQ] = useState('')
  const [state,retry] = useAsync(signal=>api.get('/api/v1/registers/'+encodeURIComponent(name)+'?'+
    new URLSearchParams({q,lease}),{signal}),[name,q,lease])
  const [raised,setRaised] = useState('')
  return <div className="page stack library">
    <header className="page-head"><h1>{name}</h1>{lease && <p>Lease {lease}</p>}</header>
    <form className="form panel no-print" onSubmit={e=>{e.preventDefault();setQ(e.currentTarget.elements.query.value)}}>
      <Resource state={catalogue} onRetry={reload}>{options=>
        <Fieldset legend="Report library">
          <Input label="Report" as="select" value={name} onChange={e=>{setParams({name:e.target.value});setQ('');setRaised('')}}>
            {options.map(n=><option key={n}>{n}</option>)}
          </Input>
          <Input key={name} label="Find across records" name="query" defaultValue={q}/>
        </Fieldset>}
      </Resource>
      <div className="row"><button>Search records</button>
        {lease && <button type="button" className="ghost" onClick={()=>setParams({name})}>All leases</button>}
        {name==='Document manager' && <Link to="/leases">Open a lease to upload files</Link>}
      </div>
    </form>
    {raised && <Notice kind="success">Issued {raised}</Notice>}
    <Resource state={state} onRetry={retry}>{data=>
      <Results key={name+q+lease} name={name} data={data} onSaved={numbers=>{setRaised(numbers.join(', '));retry()}}/>
    }</Resource>
  </div>
}

function Results({name,data:{rows,columns,truncated},onSaved}) {
  const {can} = useAuth()
  const checklist = name==='Invoice checklist detail'
  const [filters,setFilters] = useState(checklist ? {status:'due'} : {})
  const [selected,setSelected] = useState([])
  const [sort,setSort] = useState('')
  const [reverse,setReverse] = useState(false)
  const dates = columns.filter(k=>k.endsWith('_date') || ['period_from','changed_at','handed_at'].includes(k))
  const [date,setDate] = useState(dates.includes('expiry_date')?'expiry_date':dates[0])
  const [from,setFrom] = useState('')
  const [to,setTo] = useState('')
  const report = rows.filter(r=>Object.entries(filters).every(([k,v])=>!v ||
    (k==='status' ? r[k]===v : String(r[k]??'').toLowerCase().includes(v.toLowerCase()))) &&
    (!from || r[date]>=from) && (!to || (r[date] && r[date].slice(0,10)<=to)))
  if (sort) report.sort((a,b)=>String(a[sort]??'').localeCompare(String(b[sort]??''),'en',{numeric:true})*(reverse?-1:1))
  const canSelect = r => !checklist || r.status==='due'
  const chosen = report.filter(r=>selected.includes(r))
  const output = chosen.length ? chosen : report
  const reminder = name.endsWith('reminders') || name==='Move-out drafts'
  const [drafts,setDrafts] = useState(false)
  const movement = output.reduce((net,r)=>net+Math.round(Number(r.debit||0)*100)-Math.round(Number(r.credit||0)*100),0)
  const collections = <Collections name={name} chosen={chosen} refresh={()=>onSaved([])}/>
  if (!rows.length) return <>{collections}<p className="panel pad">No matching records.</p></>
  return <>
    {collections}
    {truncated && <Notice kind="error">Showing the first 5,000 matches. Narrow the search before calculating totals.</Notice>}
    <div className="panel form no-print">
      <Fieldset legend="Filters" cols={4}>
        {columns.filter(k=>['property','lease_ref','tenant','tenant_type','unit_no','units','locations','location_code',
          'collector_id','invoice_type','lease_type','status','floor_code','bay_no','status_code','tenant_ref'].includes(k)).map(k=>
          <Input key={k} label={label(k)} value={filters[k]||''} onChange={e=>{setFilters({...filters,[k]:e.target.value});setSelected([])}}
            as={k==='status'?'select':'input'}>
            {k==='status' ? <><option value="">All</option>{[...new Set(rows.map(r=>r.status))].map(s=>
              <option key={s} value={s}>{s==='due'?'Unraised':s}</option>)}</> : undefined}
          </Input>)}
        {dates.length>0 && <><Input as="select" label="Date field" value={date} onChange={e=>setDate(e.target.value)}>
          {dates.map(d=><option key={d} value={d}>{label(d)}</option>)}</Input>
          <Input label="From" type="date" value={from} onChange={e=>setFrom(e.target.value)}/>
          <Input label="Through" type="date" value={to} onChange={e=>setTo(e.target.value)}/></>}
      </Fieldset>
      <div className="row gap">
        <button className="ghost" onClick={()=>setSelected(report.filter(canSelect))}>Select all</button>
        <button className="ghost" onClick={()=>setSelected([])}>Clear selection</button>
        {can('exportData') && <button onClick={()=>exportRows(name,columns,output)}>Export CSV</button>}
        {reminder && <button onClick={()=>setDrafts(!drafts)}>{drafts?'Show list':'Prepare local drafts'}</button>}
      </div>
    </div>
    <p><strong>{report.length} records · {chosen.length} selected</strong>
      {name==='Tenant statement' && <span> · Net movement {sar(movement/100)}</span>}
      {columns.filter(k=>moneyFields.includes(k) || k==='leased_area_sqm').map(k=>
        <span key={k}> · {label(k)} {sar(output.reduce((sum,r)=>sum+Math.round(Number(r[k]||0)*100),0)/100)}</span>)}</p>
    {drafts ? output.map((r,i)=><section className="panel pad" key={i}><h2>{name} · {r.lease_ref}</h2>
      <p>Dear {r.tenant},</p><p>Regarding your lease {r.lease_ref} for {r.units},
      {name==='Expiry reminders' ? ` your contract expires on ${r.expiry_date}. Please contact Leasing to discuss renewal.` :
       name==='Move-out drafts' ? ` please confirm handover arrangements for ${r.move_out_date}.` :
       ` please review the outstanding amount of SAR ${sar(r.outstanding)}${r.invoice_no?' on invoice '+r.invoice_no+' due '+r.due_date:''}.`}</p>
      <p>Leasing office</p></section>) :
      <div className="panel report-scroll"><table className="table compact">
        <thead><tr><th className="no-print">Select</th>{columns.map(k=><th key={k}>
          <button className="link" onClick={()=>{setReverse(sort===k && !reverse);setSort(k)}}>{label(k)}</button>
        </th>)}</tr></thead>
        <tbody>{report.map((r,i)=><tr key={i} className={chosen.length && !selected.includes(r)?'no-print':''}>
          <td className="no-print"><input type="checkbox" aria-label={'Select row '+(i+1)} disabled={!canSelect(r)}
            checked={selected.includes(r)} onChange={e=>setSelected(e.target.checked?[...selected,r]:selected.filter(x=>x!==r))}/></td>
          {columns.map(k=><td key={k}>{cell(k,r[k],r)}</td>)}</tr>)}</tbody>
      </table></div>}
    {checklist && can('bill') && <SelectedCharges rows={chosen} onSaved={onSaved}/>}
  </>
}

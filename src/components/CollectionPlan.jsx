import {useState} from 'react'
import {Link} from 'react-router-dom'
import {api} from '../lib/api'
import {Input, Money, Notice, useSave} from './ui'

export default function CollectionPlan({invoice}) {
  const [lines,setLines] = useState([{due_date:invoice.due_date,amount:invoice.outstanding}])
  const {save,error,saving,done} = useSave(()=>api.put(`/api/v1/invoices/${invoice.invoice_id}/plan`,lines))
  function change(i,key,value) {
    setLines(lines.map((r,n)=>n===i?{...r,[key]:value}:r))
  }
  return <details className="panel pad"><summary>Reschedule outstanding balance</summary>
    <form className="form" onSubmit={e=>{e.preventDefault();save()}}>
      <p>Replace the collection plan for <Money value={invoice.outstanding}/>. The issued invoice is preserved.</p>
      <Link to="/registers?name=Collection%20plans">View saved plans</Link>
      {lines.map((r,i)=><div className="row gap" key={i}>
        <Input label="Collection date" type="date" min={invoice.issue_date} required value={r.due_date} onChange={e=>change(i,'due_date',e.target.value)}/>
        <Input label="Instalment" type="number" min="0.01" step="0.01" required value={r.amount} onChange={e=>change(i,'amount',e.target.value)}/>
        {lines.length>1 && <button type="button" className="ghost" onClick={()=>setLines(lines.filter((_,n)=>i!==n))}>Remove</button>}
      </div>)}
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Plan saved.</Notice>}
      <div className="row gap">
        <button type="button" className="ghost" onClick={()=>setLines([...lines,{due_date:'',amount:''}])}>Add instalment</button>
        <button disabled={saving}>Save collection plan</button>
      </div>
    </form>
  </details>
}

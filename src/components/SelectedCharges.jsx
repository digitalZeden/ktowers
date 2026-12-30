import {useState} from 'react'
import {api} from '../lib/api'
import {Fieldset, Input, Money, Notice, useSave} from './ui'

export default function SelectedCharges({rows,onSaved}) {
  const [edits,setEdits] = useState({})
  const lines = rows.map(row => ({charge_id:row.charge_id,expected:row.amount,amount:row.amount,
    description:row.description_en || '',...edits[row.charge_id]}))
  function update(id,field,value) {
    setEdits({...edits,[id]:{...edits[id],[field]:value}})
  }
  const {save,saving,error} = useSave(async form => {
    const result = await api.post('/api/v1/billing/selected',{lines,
      issue_date:form.issue.value,due_days:Number(form.terms.value)})
    onSaved(result)
  })
  if (!rows.length) return null
  const total = lines.reduce((n,l,i)=>{
    const cents = Math.round(Number(l.amount)*100)
    return n+cents+Math.round(cents*Number(rows[i].vat_rate)/100)
  },0)
  return <form className="panel form" onSubmit={e=>{
    e.preventDefault()
    if (window.confirm('Issue the selected lines, grouped by contract?')) save(e.currentTarget)
  }}>
    {error && <Notice kind="error">{error}</Notice>}
    <Fieldset legend="Review selected charges">
      <Input label="Issue date" type="date" name="issue" required/>
      <Input label="Payment terms in days" type="number" min="0" max="365" name="terms" defaultValue="0" required/>
    </Fieldset>
    {lines.map(l=><div className="row" key={l.charge_id}>
      <Input label={`Charge ${l.charge_id} amount`} type="number" min="0.01" step="0.01" required
        value={l.amount} onChange={e=>update(l.charge_id,'amount',e.target.value)}/>
      <Input label="Description" value={l.description} onChange={e=>update(l.charge_id,'description',e.target.value)}/>
    </div>)}
    <strong>Including VAT <Money value={total/100}/></strong>
    <button disabled={saving || rows.length>500}>Issue selected invoices</button>
  </form>
}

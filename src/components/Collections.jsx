import {useState} from 'react'
import {api} from '../lib/api'
import {useAuth} from '../lib/useAuth'
import {Input, Fieldset, Notice, useSave} from './ui'

export default function Collections({name,chosen,refresh}) {
  const {can} = useAuth()
  const [collectors,setCollectors] = useState([])
  const [collector,setCollector] = useState('')
  const {save,error,saving} = useSave(async (action,form)=>{
    if (action==='load') {
      const data = await api.get('/api/v1/codes')
      setCollectors(data.collector || [])
      if (!data.collector?.length) throw new Error('Create a collector in Code sets first.')
      return
    }
    if (action==='assign') {
      await api.put('/api/v1/collections/assignment',{leases:chosen.map(r=>r.lease_id),collector_id:collector})
    } else if (action==='hold') {
      await api.post('/api/v1/collections/cheques',Object.fromEntries(new FormData(form)))
    } else {
      if (!window.confirm(action==='cancel'?'Cancel the held cheque?':'Confirm funds received today and apply oldest first?')) return
      await api.post(`/api/v1/collections/cheques/${chosen[0].id}?cancel=${action==='cancel'}`)
    }
    refresh()
  })
  const assign = name==='Collector assignments'
  if (assign ? !can('approve') : name!=='Post-dated cheques' || !can('bill')) return null
  return <div className="panel form no-print">
    {error && <Notice kind="error">{error}</Notice>}
    {assign ? <div className="row gap">
      <button onClick={()=>save('load')} disabled={saving}>Load collectors</button>
      <Input label="Assign or replace collector" as="select" value={collector} onChange={e=>setCollector(e.target.value)}>
        <option value="">Choose</option>{collectors.map(r=><option key={r.code} value={r.code}>{r.name_en}</option>)}
      </Input>
      <button disabled={!collector || !chosen.length || saving} onClick={()=>save('assign')}>Assign selected</button>
    </div> : <>
      <details><summary>Hold a cheque without reducing the tenant balance</summary>
        <form onSubmit={e=>{e.preventDefault();save('hold',e.currentTarget)}}>
          <Fieldset legend="Post-dated cheque" cols={3}>
            <Input label="Lease ID" name="lease_id" type="number" required/>
            <Input label="Receipt reference" name="reference" required/>
            <Input label="Cheque number" name="cheque_no" required/>
            <Input label="Cheque date" name="cheque_date" type="date" required/>
            <Input label="Amount" name="amount" type="number" min="0.01" step="0.01" required/>
            <Input label="Remarks" name="remarks"/>
          </Fieldset>
          <button disabled={saving}>Hold cheque</button>
        </form>
      </details>
      {chosen.length===1 && chosen[0].status==='Held' && <div className="row gap">
        <button onClick={()=>save('collect')} disabled={saving}>Confirm funds received</button>
        <button onClick={()=>save('cancel')} disabled={saving}>Cancel hold</button>
      </div>}
    </>}
  </div>
}

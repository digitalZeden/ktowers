import { useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { CodeSelect, Fieldset, Input, Notice, useSave } from './ui'

export function downloadBlob(blob, name) {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(blob)
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000)
}

export function AttachmentActions({doc,onChanged}) {
  const {can} = useAuth()
  const [error,setError] = useState('')
  const path = '/api/v1/files/'+doc.id
  async function handle(remove) {
    try {
      if (!remove) downloadBlob(await api.get(path,{csv:true}),doc.title)
      else if (window.confirm('Remove this local attachment permanently?')) {
        await api.del(path)
        onChanged()
      }
    } catch (err) { setError(err.message) }
  }
  if (!doc.storage_key.startsWith('local/') || !can('writeMasters')) return null
  return <div>
    <button className="ghost" onClick={()=>handle(false)}>Download</button>
    {can('manageRates') && <button className="ghost" onClick={()=>handle(true)}>Remove</button>}
    {error && <Notice kind="error">{error}</Notice>}
  </div>
}

export function Upload({lease,onChanged}) {
  const [type,setType] = useState('CONTRACT')
  const {save,saving,error} = useSave(async form => {
    const values = new FormData(form)
    const file = values.get('file')
    if (!file.size || file.size > 10485760) throw new Error('Choose a file up to 10 MB.')
    const params = new URLSearchParams({document_type:type,filename:file.name})
    for (const k of ['unit_id','remarks','expiry_date']) if (values.get(k)) params.set(k,values.get(k))
    await api.post(`/api/v1/leases/${lease.lease_id}/files?${params}`,file)
    form.reset()
    onChanged()
  })
  return <form className="form panel" onSubmit={e=>{e.preventDefault();save(e.currentTarget)}}>
    {error && <Notice kind="error">{error}</Notice>}
    <Fieldset legend="Upload a local document">
      <CodeSelect label="File type" domain="document_type" required value={type} onChange={e=>setType(e.target.value)}/>
      <Input label="Unit" as="select" name="unit_id"><option value="">Whole contract</option>
        {lease.units.map(u=><option value={u.unit_id} key={u.unit_id}>{u.unit_no} {u.store_name}</option>)}</Input>
      <Input label="Expires" name="expiry_date" type="date"/>
      <Input label="Remarks" name="remarks"/>
      <Input label="PDF, JPEG or PNG up to 10 MB" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png" required/>
    </Fieldset>
    <button disabled={saving}>Upload file</button>
  </form>
}

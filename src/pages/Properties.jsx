import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import { api } from '../lib/api'
import {
  CodeSelect, Fieldset, Input, Notice, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

export default function Properties() {
  const {can} = useAuth()
  const [state, retry] = useAsync(() => api.get('/api/v1/properties?include_inactive=true'))
  const [editing, setEditing] = useState(null)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Properties</h1>
        {can('administerUsers') && <button onClick={()=>setEditing(editing==='+' ? null : '+')}>{editing==='+'?'Cancel':'New property'}</button>}
      </header>
      <ReportLinks names={['Property occupancy status', 'Unit occupancy detail']}/>
      {editing==='+' && <PropertyForm property={{is_active:true}} onSaved={()=>{setEditing(null);retry()}}/>}
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">No properties.</p>}>
        {(rows) => (
          <div className="stack">
            {rows.map((p) => (
              <PropertyCard key={p.property_id} property={p}
                open={editing === p.property_id}
                onToggle={() => setEditing(
                  editing === p.property_id ? null : p.property_id)}
                onSaved={retry} />
            ))}
          </div>
        )}
      </Resource>
    </div>
  )
}

function PropertyCard({ property, open, onToggle, onSaved }) {
  const { can } = useAuth()
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>{property.name_en}</h2>
          <p className="muted small">
            <span className="mono">{property.property_id}</span>
            {property.abbreviation ? ` · ${property.abbreviation}` : ''}
            {property.name_ar ? ` · ${property.name_ar}` : ''}
          </p>
        </div>
        {can('administerUsers') && (
          <button className="ghost" onClick={onToggle}>
            {open ? 'Close' : 'Edit'}
          </button>
        )}
      </header>
      {open
        ? <><PropertyForm property={property} onSaved={onSaved} /><Places id={property.property_id}/></>
        : <dl className="facts">
            <Fact label="City" value={property.city_en} />
            <Fact label="District" value={property.district_en} />
            <Fact label="Building no." value={property.building_no} />
            <Fact label="VAT no." value={property.vat_no} />
            <Fact label="Active" value={property.is_active ? 'Yes' : 'No'} />
          </dl>}
    </section>
  )
}

function Fact({ label, value }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  )
}

function PropertyForm({ property, onSaved }) {
  const [form,setForm] = useState(()=>({ ...property }))
  const set = (k) => (e) => setForm({
    ...form,
    [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
  })

  // Only what changed is sent: PATCH means "these fields", and posting the
  // whole form would overwrite values this screen never loaded.
  const { save, saving, error, done } = useSave(async () => {
    const patch = {}
    for (const [k, v] of Object.entries(form)) {
      if (v !== property[k]) patch[k] = v === '' ? null : v
    }
    if (property.property_id) await api.patch(`/api/v1/properties/${property.property_id}`, patch)
    else await api.post('/api/v1/properties',patch)
    onSaved()
  })

  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Saved.</Notice>}
      <Fieldset legend="Property">
        <Input label="Property ID" value={form.property_id ?? ''} disabled={!!property.property_id} required onChange={set('property_id')} />
        <Input label="Group name" value={form.group_name ?? ''} onChange={set('group_name')} />
        <Input label="Company name" value={form.company_name ?? ''} onChange={set('company_name')} />
        <Input label="Portfolio" value={form.portfolio ?? ''} onChange={set('portfolio')} />
        <Input label="Abbreviation" value={form.abbreviation ?? ''} onChange={set('abbreviation')} />
        <Input label="Area code" value={form.area_code ?? ''} onChange={set('area_code')} />
        <Input label="Area name" value={form.area_name ?? ''} onChange={set('area_name')} />
        <Input label="Building name" value={form.building_name ?? ''} onChange={set('building_name')} />
        <Input label="Street en" value={form.street_en ?? ''} onChange={set('street_en')} />
        <Input label="Street ar" value={form.street_ar ?? ''} onChange={set('street_ar')} />
        <Input label="Country en" value={form.country_en ?? ''} onChange={set('country_en')} />
        <Input label="Country ar" value={form.country_ar ?? ''} onChange={set('country_ar')} />
        <Input label="Fax" value={form.fax ?? ''} onChange={set('fax')} />
        <Input label="Management office" value={form.management_office ?? ''} onChange={set('management_office')} />
        <Input label="Office address" value={form.office_address ?? ''} onChange={set('office_address')} />
        <Input label="Remarks" value={form.remarks ?? ''} onChange={set('remarks')} />

        <Input label="Name" value={form.name_en ?? ''} onChange={set('name_en')}
               required />
        <Input label="Name (Arabic)" value={form.name_ar ?? ''} dir="rtl"
               onChange={set('name_ar')} />
        <label className="check"><input type="checkbox" checked={!!form.let_by_area} onChange={set('let_by_area')} />
          Let by area: the dashboard shows its square metres instead of its units</label>
      </Fieldset>
      <Fieldset legend="National address">
        <Input label="Building no." value={form.building_no ?? ''}
               onChange={set('building_no')} />
        <Input label="Additional no." value={form.additional_no ?? ''}
               onChange={set('additional_no')}
               hint="The 4-digit secondary number" />
        <Input label="District" value={form.district_en ?? ''}
               onChange={set('district_en')} />
        <Input label="District (Arabic)" value={form.district_ar ?? ''} dir="rtl"
               onChange={set('district_ar')} />
        <Input label="City" value={form.city_en ?? ''} onChange={set('city_en')} />
        <Input label="City (Arabic)" value={form.city_ar ?? ''} dir="rtl"
               onChange={set('city_ar')} />
        <Input label="Post code" value={form.post_code ?? ''}
               onChange={set('post_code')} />
        <Input label="P.O. box" value={form.po_box ?? ''} onChange={set('po_box')} />
      </Fieldset>
      <Fieldset legend="Contact and registration">
        <Input label="Phone" value={form.phone ?? ''} onChange={set('phone')} />
        <Input label="E-mail" type="email" value={form.email ?? ''}
               onChange={set('email')} />
        <Input label="VAT no." value={form.vat_no ?? ''} onChange={set('vat_no')} />
        <Input label="Manager name" value={form.manager_name ?? ''}
               onChange={set('manager_name')} />
      </Fieldset>
      <div className="form-actions">
        <label className="check">
          <input type="checkbox" checked={form.is_active}
                 onChange={set('is_active')} /> Active
        </label>
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save property'}
        </button>
      </div>
    </form>
  )
}

function Places({id}) {
  const path = `/api/v1/properties/${id}/places`
  const [state,retry] = useAsync(()=>api.get(path),[path])
  const empty = {kind:'building',code:'',name_en:'',name_ar:''}
  const [form,setForm] = useState(empty)
  const set = key => e => setForm({...form,[key]:e.target.value})
  const {save,saving,error} = useSave(async()=>{
    await api.put(path,form)
    setForm(empty)
    retry()
  })
  return <form className="form" onSubmit={e=>{e.preventDefault();save()}}>
    <Resource state={state} onRetry={retry}>{rows=><div className="quick-links">{rows.map(r=>
      <button className="ghost" type="button" key={r.kind+r.code} onClick={()=>setForm({...r,name_ar:r.name_ar||''})}>
        {r.kind} {r.code} · {r.name_en}</button>)}</div>}</Resource>
    <Fieldset legend="Buildings, areas, zones and location billing">
      <Input label="Type" as="select" value={form.kind} onChange={e=>setForm({...empty,kind:e.target.value})}>
        {['building','area','zone','location'].map(k=><option key={k}>{k}</option>)}</Input>
      {form.kind==='location' ? <>
        <CodeSelect domain="unit_location" label="Location" value={form.code} onChange={set('code')} required/>
        <CodeSelect domain="invoice_type" label="Invoice type" value={form.name_en} onChange={set('name_en')} required/>
      </> : <>
        <Input label="Code" value={form.code} onChange={set('code')} required/>
        <Input label="English name" value={form.name_en} onChange={set('name_en')} required/>
        <Input label="Arabic name" value={form.name_ar} onChange={set('name_ar')}/>
      </>}
    </Fieldset>
    {error && <Notice kind="error">{error}</Notice>}
    <button disabled={saving}>Save location or place</button>
  </form>
}

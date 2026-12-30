import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import {
  CodeSelect, Fieldset, Input, Notice, Pill, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'

const EMPTY = {
  tenant_type: 'T',
  company_name_en: '', company_name_ar: '', trading_name: '',
  title: '', first_name: '', second_name: '', third_name: '', family_name: '',
  gender: '', date_of_birth: '', nationality_code: '',
  id_type: '', id_no: '', id_expiry_date: '',
  commercial_reg_no: '', commercial_reg_date: '', commercial_reg_date_hijri: '',
  vat_no: '', shop_licence_no: '',
  contact_person: '', contact_person_phone: '',
  mobile: '', office_phone: '', res_phone: '', email: '',
  building_no: '', additional_no: '', street_en: '', street_ar: '',
  district_en: '', district_ar: '', city_en: '', city_ar: '',
  post_code: '', po_box: '',
  office_name: '', office_address: '',
  guarantor_name: '', guarantor_contact_person: '',
  employee_no: '', emergency_phone: '', fax: '', country_en: '', country_ar: '',
  address_en: '', address_ar: '', contact_person_address: '',
  remarks: '',
}

export default function TenantForm() {
  const { ref } = useParams()
  const isNew = !ref
  const [state, retry] = useAsync(
    () => (isNew ? Promise.resolve(null) : api.get(`/api/v1/tenants/${ref}`)),
    [ref])

  if (isNew) return <Editor tenant={null} />
  return (
    <div className="page">
      <Resource state={state} onRetry={retry}>
        {(tenant) => <Editor tenant={tenant} onSaved={retry} />}
      </Resource>
    </div>
  )
}

function Editor({ tenant, onSaved }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const isNew = !tenant
  const [properties] = useAsync(() => api.get('/api/v1/properties'))
  const copyAddress = id => {
    const property = properties.data?.find(p => p.property_id === id)
    if (!property) return
    const address = {}
    for (const k of ['building_no','additional_no','street_en','street_ar','district_en','district_ar','city_en','city_ar','country_en','country_ar','post_code','po_box']) {
      if (property[k]) address[k] = property[k]
    }
    setForm({...form, ...address})
  }
  const editable = can('writeMasters')

  const [form, setForm] = useState(() => {
    if (!tenant) return { ...EMPTY }
    const next = { ...EMPTY }
    for (const k of Object.keys(EMPTY)) {
      if (tenant[k] != null) next[k] = tenant[k]
    }
    next.status_code = tenant.status_code
    next.police_case = tenant.police_case
    return next
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const [isCompany, setCompany] = useState(!tenant || Boolean(tenant.company_name_en || tenant.company_name_ar))

  const { save, saving, error, done } = useSave(async () => {
    // '' is not the same as "not given": the API takes null for absent.
    const body = {}
    for (const [k, v] of Object.entries(form)) {
      if ((tenant?.[k] ?? '') === v) continue
      if (isNew && !isCompany && (k.startsWith('company_') || k.startsWith('commercial_'))) continue
      body[k] = v === '' ? null : v
    }
    body.tenant_type = form.tenant_type
    if (!isNew) {
      for (const k of ['company_name_en', 'company_name_ar', 'first_name', 'family_name', 'id_type', 'id_no']) {
        body[k] = form[k] || null
      }
    }
    if (isNew) {
      const created = await api.post('/api/v1/tenants', body)
      // The reference is minted by the server — that is the whole point of a
      // unique tenant id — so go to the record it actually created.
      navigate(`/tenants/${created.tenant_ref}`)
    } else {
      await api.patch(`/api/v1/tenants/${tenant.tenant_ref}`, body)
      onSaved()
    }
  })

  const body = (
    <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && !isNew && <Notice kind="success">Saved.</Notice>}

      <Fieldset legend="Tenant">
        <CodeSelect label="Tenant type" domain="tenant_type" required value={form.tenant_type}
                    onChange={set('tenant_type')} disabled={!editable} />
        <Input label="Record for" as="select" value={isCompany ? 'company' : 'individual'}
               disabled={!isNew} onChange={e => setCompany(e.target.value === 'company')}>
          <option value="company">Company</option>
          <option value="individual">Individual</option>
        </Input>
        {!isNew && (
          <Input label="Tenant ID" value={tenant.tenant_ref} readOnly
                 hint="Issued by the system; it never changes" />
        )}
      </Fieldset>

      {isCompany ? (
        <Fieldset legend="Company">
          <Input label="Company name" value={form.company_name_en}
                 onChange={set('company_name_en')} disabled={!editable}
                 required={isCompany} />
          <Input label="Company name (Arabic)" value={form.company_name_ar}
                 dir="rtl" onChange={set('company_name_ar')}
                 disabled={!editable} />
          <Input label="Trading name" value={form.trading_name}
                 onChange={set('trading_name')} disabled={!editable} />
          <Input label="Commercial reg. no." value={form.commercial_reg_no}
                 onChange={set('commercial_reg_no')} disabled={!editable} />
          <Input label="CR date" type="date" value={form.commercial_reg_date}
                 onChange={set('commercial_reg_date')} disabled={!editable} />
          <Input label="CR date (Hijri)" value={form.commercial_reg_date_hijri}
                 onChange={set('commercial_reg_date_hijri')}
                 disabled={!editable} placeholder="1447-06-01" />
          <Input label="Shop licence no." value={form.shop_licence_no}
                 onChange={set('shop_licence_no')} disabled={!editable} />
          <Input label="VAT no." value={form.vat_no} onChange={set('vat_no')}
                 disabled={!editable} hint="15 digits" />
        </Fieldset>
      ) : (
        <Fieldset legend="Person" cols={3}>
          <Input label="Title" value={form.title} onChange={set('title')}
                 disabled={!editable} />
          <Input label="First name" value={form.first_name}
                 onChange={set('first_name')} disabled={!editable} />
          <Input label="Second name" value={form.second_name}
                 onChange={set('second_name')} disabled={!editable} />
          <Input label="Third name" value={form.third_name}
                 onChange={set('third_name')} disabled={!editable} />
          <Input label="Family name" value={form.family_name}
                 onChange={set('family_name')} disabled={!editable} />
          <Input label="Gender" as="select" value={form.gender}
                 onChange={set('gender')} disabled={!editable}>
            <option value="">—</option>
            <option value="M">Male</option>
            <option value="F">Female</option>
          </Input>
          <Input label="Date of birth" type="date" value={form.date_of_birth}
                 onChange={set('date_of_birth')} disabled={!editable} />
        </Fieldset>
      )}

      <Fieldset legend="Identity">
        {/* No nationality code table was migrated, so this stays free text
            rather than a select with nothing in it. */}
        <Input label="Nationality" value={form.nationality_code}
               onChange={set('nationality_code')} disabled={!editable}
               hint="ISO country code, e.g. SA" />
        <CodeSelect label="ID type" domain="id_type" value={form.id_type}
                    onChange={set('id_type')} disabled={!editable} />
        <Input label="ID number" value={form.id_no} onChange={set('id_no')}
               disabled={!editable} />
        <Input label="ID expiry" type="date" value={form.id_expiry_date}
               onChange={set('id_expiry_date')} disabled={!editable} />
      </Fieldset>

      <Fieldset legend="Contact person">
        <Input label="Contact person" value={form.contact_person}
               onChange={set('contact_person')} disabled={!editable} />
        <Input label="Contact phone" value={form.contact_person_phone}
               onChange={set('contact_person_phone')} disabled={!editable} />
        <Input label="Mobile" value={form.mobile} onChange={set('mobile')}
               disabled={!editable} hint="05… or +9665…" />
        <Input label="E-mail" type="email" value={form.email}
               onChange={set('email')} disabled={!editable} />
        <Input label="Office phone" value={form.office_phone}
               onChange={set('office_phone')} disabled={!editable} />
        <Input label="Home phone" value={form.res_phone}
               onChange={set('res_phone')} disabled={!editable} />
      </Fieldset>

      <Fieldset legend="Additional details">
        <Input label="Employee ID" value={form.employee_no} onChange={set('employee_no')} disabled={!editable} />
        <Input label="Emergency phone" value={form.emergency_phone} onChange={set('emergency_phone')} disabled={!editable} />
        <Input label="Fax" value={form.fax} onChange={set('fax')} disabled={!editable} />
        <Input label="Contact address" value={form.contact_person_address} onChange={set('contact_person_address')} disabled={!editable} />
        {!isNew && <Input label="Tenant status" as="select" disabled={!can('approve')} value={form.status_code} onChange={set('status_code')}>
          <option value="A">Active</option><option value="B">Blacklisted</option></Input>}
        {!isNew && <label className="check"><input type="checkbox" disabled={!editable} checked={form.police_case}
          onChange={e => setForm({...form,police_case:e.target.checked})}/> Police case</label>}
      </Fieldset>
      <Fieldset legend="National address">
        <Input label="Copy address from property" as="select" disabled={!editable} value="" onChange={e => copyAddress(e.target.value)}>
          <option value="">Choose property</option>
          {properties.data?.map(p => <option key={p.property_id} value={p.property_id}>{p.name_en}</option>)}
        </Input>
        <Input label="Country" value={form.country_en} onChange={set('country_en')} disabled={!editable} />
        <Input label="Country (Arabic)" value={form.country_ar} onChange={set('country_ar')} disabled={!editable} />
        <Input label="Address" value={form.address_en} onChange={set('address_en')} disabled={!editable} />
        <Input label="Address (Arabic)" value={form.address_ar} onChange={set('address_ar')} disabled={!editable} />

        <Input label="Building no." value={form.building_no}
               onChange={set('building_no')} disabled={!editable} />
        <Input label="Additional no." value={form.additional_no}
               onChange={set('additional_no')} disabled={!editable} />
        <Input label="Street" value={form.street_en} onChange={set('street_en')}
               disabled={!editable} />
        <Input label="Street (Arabic)" value={form.street_ar} dir="rtl"
               onChange={set('street_ar')} disabled={!editable} />
        <Input label="District" value={form.district_en}
               onChange={set('district_en')} disabled={!editable} />
        <Input label="District (Arabic)" value={form.district_ar} dir="rtl"
               onChange={set('district_ar')} disabled={!editable} />
        <Input label="City" value={form.city_en} onChange={set('city_en')}
               disabled={!editable} />
        <Input label="City (Arabic)" value={form.city_ar} dir="rtl"
               onChange={set('city_ar')} disabled={!editable} />
        <Input label="Post code" value={form.post_code}
               onChange={set('post_code')} disabled={!editable} />
        <Input label="P.O. box" value={form.po_box} onChange={set('po_box')}
               disabled={!editable} />
      </Fieldset>

      <Fieldset legend="Office">
        <Input label="Office name" value={form.office_name}
               onChange={set('office_name')} disabled={!editable} />
        <Input label="Office address" value={form.office_address}
               onChange={set('office_address')} disabled={!editable} />
      </Fieldset>

      <Fieldset legend="Guarantor">
        <Input label="Guarantor" value={form.guarantor_name}
               onChange={set('guarantor_name')} disabled={!editable} />
        <Input label="Guarantor contact"
               value={form.guarantor_contact_person}
               onChange={set('guarantor_contact_person')}
               disabled={!editable} />
      </Fieldset>

      <Fieldset legend="Remarks" cols={1}>
        <Input label="Remarks" as="textarea" rows={3} value={form.remarks}
               onChange={set('remarks')} disabled={!editable} />
      </Fieldset>

      {editable && (
        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : isNew ? 'Create tenant' : 'Save tenant'}
          </button>
        </div>
      )}
    </form>
  )

  if (isNew) {
    return (
      <div className="page">
        <header className="page-head">
          <h1>New tenant</h1>
          <p className="muted">
            The tenant ID is issued on save and never changes.
          </p>
        </header>
        {body}
      </div>
    )
  }

  return (
    <>
      <header className="page-head row">
        <div>
          <h1>{tenant.display_name}</h1>
          <p className="muted">
            <span className="mono">{tenant.tenant_ref}</span>
            {tenant.display_name_ar ? ` · ${tenant.display_name_ar}` : ''}
            {' · created '}{day(tenant.created_at)}
          </p>
        </div>
        <div className="row gap">
          {tenant.police_case && <Pill tone="bad">Police case</Pill>}
          <Pill tone={tenant.status_code === 'A' ? 'good' : 'neutral'}>
            {tenant.status_code === 'A' ? 'Active' : tenant.status_code}
          </Pill>
        </div>
      </header>
      {body}
    </>
  )
}

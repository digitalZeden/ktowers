import { Frequency } from '../components/ContractSettings'
import TenantPicker from '../components/TenantPicker'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import {
  CodeSelect, Fieldset, Input, Notice, Resource, useAsync, useSave,
} from '../components/ui'

/**
 * Contract setup, the creating half.
 *
 * A lease starts as a DRAFT and nothing else: no rent, no units, no approval.
 * That is deliberate: a contract typed in one pass is easily wrong. The dates are
 * checked as you type, the lease is created in draft, and rent and units are
 * added on its own screen before anyone can submit it for approval.
 *
 * Every date carries a Hijri twin because the contracts themselves do.
 */
export default function LeaseNew() {
  const navigate = useNavigate()
  const [props_, retryProps] = useAsync(() => api.get('/api/v1/properties'))
  const [tenantQuery, setTenantQuery] = useState('')
  const [tenant, setTenant] = useState(null)

  const [form, setForm] = useState({
    property_id: '', lease_type: '', billing_months: '', start_date: '', activity_date: '' ,
    commencement_date: '', expiry_date: '',
    commencement_date_hijri: '', expiry_date_hijri: '',
    term_sheet_date: '', opening_date: '',
    lease_period_months: '',
    ejar_contract_id: '', lawyer_case_id: '',
    count_male: '', count_female: '', count_handicap: '',
    activity: '', remarks: '',
    has_vat: true, has_cam: false, has_marketing: false, has_taxes: false,
    has_other_charges: false, one_time_invoice_only: false,
  })
  const set = (k) => (e) => setForm({
    ...form,
    [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
  })

  // Caught here rather than by the server, so the person sees it while they
  // are still looking at the two fields in question.
  const datesWrong =
    form.commencement_date && form.expiry_date &&
    form.expiry_date <= form.commencement_date

  const { save, saving, error } = useSave(async () => {
    const body = {
      property_id: form.property_id,
      tenant_id: tenant.tenant_id,
      lease_type: form.lease_type,
      billing_months: Number(form.billing_months) || null,
      start_date: form.start_date || null, activity_date: form.activity_date || null,
      commencement_date: form.commencement_date,
      expiry_date: form.expiry_date,
      has_vat: form.has_vat, has_cam: form.has_cam,
      has_marketing: form.has_marketing, has_taxes: form.has_taxes,
      has_other_charges: form.has_other_charges,
      one_time_invoice_only: form.one_time_invoice_only,
    }
    for (const k of ['commencement_date_hijri', 'expiry_date_hijri',
                     'term_sheet_date', 'opening_date', 'ejar_contract_id',
                     'lawyer_case_id', 'activity', 'remarks']) {
      if (form[k]) body[k] = form[k]
    }
    for (const k of ['lease_period_months', 'count_male', 'count_female',
                     'count_handicap']) {
      if (form[k] !== '') body[k] = Number(form[k])
    }
    const created = await api.post('/api/v1/leases', body)
    navigate(`/leases/${created.lease_ref}`)
  })

  const ready = tenant && form.property_id && form.lease_type &&
    form.commencement_date && form.expiry_date && !datesWrong

  return (
    <div className="page">
      <header className="page-head">
        <h1>New lease</h1>
        <p className="muted">
          Created as a draft. Rent and units come next, then approval.
        </p>
      </header>

      <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
        {error && <Notice kind="error">{error}</Notice>}

        <Fieldset legend="Tenant" cols={1}>
          {tenant ? (
            <div className="row gap">
              <strong>{tenant.display_name}</strong>
              <span className="mono muted">{tenant.tenant_ref}</span>
              <button type="button" className="ghost"
                      onClick={() => setTenant(null)}>Change</button>
            </div>
          ) : (
            <TenantPicker query={tenantQuery} onQuery={setTenantQuery}
                          onPick={setTenant} />
          )}
        </Fieldset>

        <Fieldset legend="Contract">
          <Resource state={props_} onRetry={retryProps}>
            {(rows) => (
              <Input label="Property" as="select" value={form.property_id}
                     onChange={set('property_id')} required>
                <option value="">—</option>
                {rows.map((p) => (
                  <option key={p.property_id} value={p.property_id}>
                    {p.name_en}
                  </option>
                ))}
              </Input>
            )}
          </Resource>
          <CodeSelect label="Lease type" domain="lease_type"
                      value={form.lease_type} onChange={set('lease_type')}
                      required />
          <Input label="Lease period (months)" type="number" min="1"
                 value={form.lease_period_months}
                 onChange={set('lease_period_months')} />
          <Input label="Activity" value={form.activity}
                 onChange={set('activity')} />
        </Fieldset>

        <Fieldset legend="Contract period">
          <Frequency value={form.billing_months} onChange={set('billing_months')}/>
          <Input label="Start date" type="date" value={form.start_date} onChange={set('start_date')} />
          <Input label="Activity date" type="date" value={form.activity_date} onChange={set('activity_date')} />
          <Input label="Term sheet date" type="date" value={form.term_sheet_date}
                 onChange={set('term_sheet_date')} />
          <Input label="Opening date" type="date" value={form.opening_date}
                 onChange={set('opening_date')} />
          <Input label="Commencement date" type="date" required
                 value={form.commencement_date}
                 onChange={set('commencement_date')} />
          <Input label="Commencement (Hijri)" placeholder="1447-06-01"
                 value={form.commencement_date_hijri}
                 onChange={set('commencement_date_hijri')} />
          <Input label="Expiry date" type="date" required
                 value={form.expiry_date} onChange={set('expiry_date')}
                 error={datesWrong
                   ? 'The expiry date must be after the commencement date.'
                   : null} />
          <Input label="Expiry (Hijri)" placeholder="1448-05-30"
                 value={form.expiry_date_hijri}
                 onChange={set('expiry_date_hijri')} />
        </Fieldset>

        <Fieldset legend="Registration">
          <Input label="Ejar contract ID" value={form.ejar_contract_id}
                 onChange={set('ejar_contract_id')}
                 hint="The national lease registry reference" />
          <Input label="Lawyer case ID" value={form.lawyer_case_id}
                 onChange={set('lawyer_case_id')} />
        </Fieldset>

        <Fieldset legend="Occupancy" cols={3}>
          <Input label="Male" type="number" min="0" value={form.count_male}
                 onChange={set('count_male')} />
          <Input label="Female" type="number" min="0" value={form.count_female}
                 onChange={set('count_female')} />
          <Input label="Handicap" type="number" min="0"
                 value={form.count_handicap} onChange={set('count_handicap')} />
        </Fieldset>

        <Fieldset legend="Charges on this lease" cols={3}>
          {[['has_vat', 'VAT'], ['has_cam', 'CAM'],
            ['has_marketing', 'Marketing'], ['has_taxes', 'Taxes'],
            ['has_other_charges', 'Other charges'],
            ['one_time_invoice_only', 'One-time invoice only']].map(
            ([k, label]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={form[k]} onChange={set(k)} />
                {' '}{label}
              </label>
            ))}
        </Fieldset>

        <Fieldset legend="Remarks" cols={1}>
          <Input label="Remarks" as="textarea" rows={3} value={form.remarks}
                 onChange={set('remarks')} />
        </Fieldset>

        <div className="form-actions">
          <button type="submit" disabled={!ready || saving}>
            {saving ? 'Creating…' : 'Create draft lease'}
          </button>
        </div>
      </form>
    </div>
  )
}

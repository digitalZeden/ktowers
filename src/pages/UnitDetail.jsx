import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import {
  UnitClassSelect, CodeSelect, Fieldset, Input, Money, Notice, Resource, useAsync, useSave,
} from '../components/ui'
import { useAuth } from '../lib/useAuth'
import { UNIT_STATUS, UnitStatus } from './Units'

/**
 * Unit setup, unit rent and the status journal,
 * on one screen under tabs.
 *
 * One record with a Rent tab, so it is never edited from two places.
 *
 * The unit is deliberately mixed-use: bedrooms and kitchens sit beside zone
 * and unit class, because one table serves flats and shops alike.
 */
export default function UnitDetail() {
  const { unitId } = useParams()
  const [tab, setTab] = useState('setup')
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/units/${unitId}`), [unitId])

  return (
    <div className="page">
      <Resource state={state} onRetry={retry}>
        {(unit) => (
          <>
            <header className="page-head row">
              <div>
                <h1 className="mono">{unit.unit_no}</h1>
                <p className="muted">
                  {unit.description_en || 'No description'}
                  {unit.zone_code ? ` · Zone ${unit.zone_code}` : ''}
                  {unit.floor_level ? ` · Floor ${unit.floor_level}` : ''}
                </p>
              </div>
              <span>{unit.pending_invoices} pending invoices</span>
              <UnitStatus code={unit.status_code} />
            </header>

            <nav className="tabs">
              {[['setup', 'Unit setup'], ['rent', 'Rent'],
                ['status', 'Status'], ['history', 'History'],
                ['keys', 'Keys']].map(([key, label]) => (
                <button key={key} className={tab === key ? 'on' : ''}
                        onClick={() => setTab(key)}>{label}</button>
              ))}
            </nav>

            {tab === 'setup' && <Setup unit={unit} onSaved={retry} />}
            {tab === 'rent' && <Rent unit={unit} onSaved={retry} />}
            {tab === 'status' && <Status unit={unit} onSaved={retry} />}
            {tab === 'history' && <History unitId={unit.unit_id} />}
            {tab === 'keys' && <Keys unitId={unit.unit_id} />}
          </>
        )}
      </Resource>
    </div>
  )
}

/** Sends only the fields that changed, and turns '' back into null. */
function patchOf(form, unit) {
  const patch = {}
  for (const [k, v] of Object.entries(form)) {
    const now = v === '' ? null : v
    if (String(now ?? '') !== String(unit[k] ?? '')) patch[k] = now
  }
  return patch
}

function Setup({ unit, onSaved }) {
  const { can } = useAuth()
  const editable = can('writeMasters')
  const [form, setForm] = useState({
    unit_type_code: unit.unit_type_code ?? '',
    on_rent_or_sale: unit.on_rent_or_sale ?? '',
    cost_center: unit.cost_center ?? '',
    phone_no: unit.phone_no ?? '',
    ext_1: unit.ext_1 ?? '',
    ext_2: unit.ext_2 ?? '',
    storeys: unit.storeys ?? '',
    dining: unit.dining ?? '',
    drawing: unit.drawing ?? '',
    notes: unit.notes ?? '',
    unit_no: unit.unit_no ?? '', master_unit_no: unit.master_unit_no ?? '',
    zone_code: unit.zone_code ?? '', location_code: unit.location_code ?? '',
    usage_code: unit.usage_code ?? '', category_code: unit.category_code ?? '',
    class_code: unit.class_code ?? '', floor_level: unit.floor_level ?? '',
    description_en: unit.description_en ?? '',
    description_ar: unit.description_ar ?? '',
    furnish_status: unit.furnish_status ?? '',
    bedrooms: unit.bedrooms ?? '', bathrooms: unit.bathrooms ?? '',
    kitchens: unit.kitchens ?? '', garages: unit.garages ?? '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error, done } = useSave(async () => {
    await api.patch(`/api/v1/units/${unit.unit_id}`, patchOf(form, unit))
    onSaved()
  })

  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Saved.</Notice>}
      <Fieldset legend="Unit detail">
        <Input label="Unit number" value={form.unit_no} onChange={set('unit_no')}
               disabled={!editable} required />
        <Input label="Master unit number" value={form.master_unit_no}
               onChange={set('master_unit_no')} disabled={!editable} />
        {/* There is no list of zones: it is free text. */}
        <Input label="Zone" value={form.zone_code} onChange={set('zone_code')}
               disabled={!editable} />
        <CodeSelect label="Location" domain="unit_location" value={form.location_code}
                    onChange={set('location_code')} disabled={!editable} />
        <CodeSelect label="Usage" domain="usage_type" value={form.usage_code}
                    onChange={set('usage_code')} disabled={!editable} />
        <CodeSelect label="Category" domain="unit_category"
                    value={form.category_code} onChange={set('category_code')}
                    disabled={!editable} />
        <UnitClassSelect value={form.class_code}
                    onChange={set('class_code')} disabled={!editable} />
        <Input label="Floor level" value={form.floor_level}
               onChange={set('floor_level')} disabled={!editable} />
        <Input label="Description" value={form.description_en}
               onChange={set('description_en')} disabled={!editable} />
        <Input label="Description (Arabic)" value={form.description_ar}
               dir="rtl" onChange={set('description_ar')} disabled={!editable} />
      </Fieldset>
      <Fieldset legend="Contents" cols={3}>
        <CodeSelect domain="unit_type" label="Unit type" value={form.unit_type_code} onChange={set('unit_type_code')} disabled={!editable} />
        <Input label="Rent or sale" value={form.on_rent_or_sale} onChange={set('on_rent_or_sale')} disabled={!editable} />
        <Input label="Cost centre" value={form.cost_center} onChange={set('cost_center')} disabled={!editable} />
        <Input label="Phone" value={form.phone_no} onChange={set('phone_no')} disabled={!editable} />
        <Input label="Extension 1" value={form.ext_1} onChange={set('ext_1')} disabled={!editable} />
        <Input label="Extension 2" value={form.ext_2} onChange={set('ext_2')} disabled={!editable} />
        <Input label="Storeys" type="number" min="0" value={form.storeys} onChange={set('storeys')} disabled={!editable} />
        <Input label="Dining rooms" type="number" min="0" value={form.dining} onChange={set('dining')} disabled={!editable} />
        <Input label="Drawing rooms" type="number" min="0" value={form.drawing} onChange={set('drawing')} disabled={!editable} />
        <Input label="Notes" value={form.notes} onChange={set('notes')} disabled={!editable} />
        <Input label="Furnish status" value={form.furnish_status}
               onChange={set('furnish_status')} disabled={!editable} />
        <Input label="Bedrooms" type="number" min="0" value={form.bedrooms}
               onChange={set('bedrooms')} disabled={!editable} />
        <Input label="Bathrooms" type="number" min="0" value={form.bathrooms}
               onChange={set('bathrooms')} disabled={!editable} />
        <Input label="Kitchens" type="number" min="0" value={form.kitchens}
               onChange={set('kitchens')} disabled={!editable} />
        <Input label="Garages" type="number" min="0" value={form.garages}
               onChange={set('garages')} disabled={!editable} />
      </Fieldset>
      {editable && (
        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save unit'}
          </button>
        </div>
      )}
    </form>
  )
}

/** The rent-change view of the same record. */
function Rent({ unit, onSaved }) {
  const { can } = useAuth()
  const editable = can('writeMasters')
  const [form, setForm] = useState({
    charge_per_annum: unit.charge_per_annum ?? '',
    fee_electricity_mo: unit.fee_electricity_mo ?? '',
    fee_mgmt_mo: unit.fee_mgmt_mo ?? '',
    fee_tv_mo: unit.fee_tv_mo ?? '',
    max_discount_pct: unit.max_discount_pct ?? '',
    penalty_active: unit.penalty_active,
    area_sqm: unit.area_sqm ?? '',
    charge_per_sqm_yr: unit.charge_per_sqm_yr ?? '',
    rent_monthly: unit.rent_monthly ?? '',
    fee_electricity_yr: unit.fee_electricity_yr ?? '',
    fee_tv_yr: unit.fee_tv_yr ?? '',
    fee_mgmt_yr: unit.fee_mgmt_yr ?? '',
    move_out_fee: unit.move_out_fee ?? '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error, done } = useSave(async () => {
    await api.patch(`/api/v1/units/${unit.unit_id}`, patchOf(form, unit))
    onSaved()
  })

  const n = (v) => (v === '' || v == null ? 0 : Number(v))
  const yearlyRent = form.charge_per_annum === '' ? n(form.rent_monthly) * 12 : n(form.charge_per_annum)
  const yearlyCharges =
    n(form.fee_electricity_yr) + n(form.fee_tv_yr) + n(form.fee_mgmt_yr)

  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Rent updated.</Notice>}
      <Fieldset legend="Unit rent detail">
        <Input label="Area (m²)" type="number" step="0.01" value={form.area_sqm}
               onChange={set('area_sqm')} disabled={!editable} />
        <Input label="Annual charge per m²" type="number" step="0.01"
               value={form.charge_per_sqm_yr}
               onChange={set('charge_per_sqm_yr')} disabled={!editable} />
        <Input label="Rent per month" type="number" step="0.01"
               value={form.rent_monthly} onChange={set('rent_monthly')}
               disabled={!editable} />
        <Input label="Move-out fee" type="number" step="0.01"
               value={form.move_out_fee} onChange={set('move_out_fee')}
               disabled={!editable} />
      </Fieldset>
      <Fieldset legend="Rent and monthly charges">
        <Input label="Annual rent" type="number" min="0" step="0.01" value={form.charge_per_annum} onChange={set('charge_per_annum')} disabled={!editable} />
        <Input label="Monthly electricity" type="number" min="0" step="0.01" value={form.fee_electricity_mo} onChange={set('fee_electricity_mo')} disabled={!editable} />
        <Input label="Monthly management" type="number" min="0" step="0.01" value={form.fee_mgmt_mo} onChange={set('fee_mgmt_mo')} disabled={!editable} />
        <Input label="Monthly TV" type="number" min="0" step="0.01" value={form.fee_tv_mo} onChange={set('fee_tv_mo')} disabled={!editable} />
        <Input label="Maximum discount (%)" type="number" min="0" step="0.01" value={form.max_discount_pct} onChange={set('max_discount_pct')} disabled={!editable} />
        <label className="check"><input type="checkbox" disabled={!editable} checked={form.penalty_active}
          onChange={e => setForm({...form, penalty_active:e.target.checked})} /> Penalty active</label>
      </Fieldset>
      <Fieldset legend="Charges (yearly)" cols={3}>
        <Input label="Electricity" type="number" step="0.01"
               value={form.fee_electricity_yr}
               onChange={set('fee_electricity_yr')} disabled={!editable} />
        <Input label="TV" type="number" step="0.01" value={form.fee_tv_yr}
               onChange={set('fee_tv_yr')} disabled={!editable} />
        <Input label="Management" type="number" step="0.01"
               value={form.fee_mgmt_yr} onChange={set('fee_mgmt_yr')}
               disabled={!editable} />
      </Fieldset>

      {/* Shown, not stored: a total kept as a column drifts from its parts. */}
      <dl className="facts">
        <div className="fact">
          <dt>Monthly total</dt><dd><Money value={n(form.rent_monthly)+n(form.fee_electricity_mo)+n(form.fee_tv_mo)+n(form.fee_mgmt_mo)}/></dd>
        </div>
        <div className="fact"><dt>Rent, yearly</dt><dd><Money value={yearlyRent} /></dd>
        </div>
        <div className="fact">
          <dt>Charges, yearly</dt><dd><Money value={yearlyCharges} /></dd>
        </div>
        <div className="fact">
          <dt>Rent + charges</dt>
          <dd><strong><Money value={yearlyRent + yearlyCharges} /></strong></dd>
        </div>
      </dl>

      {editable && (
        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Update rent'}
          </button>
        </div>
      )}
    </form>
  )
}

/** Status changes are journalled, so this writes a reason, not just a code. */
function Status({ unit, onSaved }) {
  const { can } = useAuth()
  const [code, setCode] = useState(unit.status_code)
  const [remarks, setRemarks] = useState('')
  const { save, saving, error, done } = useSave(async () => {
    await api.post(`/api/v1/units/${unit.unit_id}/status`,
      { status_code: code, remarks: remarks || null })
    setRemarks('')
    onSaved()
  })

  if (!can('changeUnitStatus') || ['O','B'].includes(unit.status_code)) {
    return (
      <div className="panel pad">
        <p>Current status: <UnitStatus code={unit.status_code} /></p>
        <p className="muted">{unit.status_remarks || 'No remarks.'}</p>
      </div>
    )
  }

  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Status changed, and recorded.</Notice>}
      <Fieldset legend="Unit status">
        <Input label="Status" as="select" value={code}
               onChange={(e) => setCode(e.target.value)}>
          {Object.entries(UNIT_STATUS).map(([c, [label]]) => (
            <option key={c} disabled={["O","B"].includes(c)} value={c}>{label}</option>
          ))}
        </Input>
        <Input label="Remarks" value={remarks}
               onChange={(e) => setRemarks(e.target.value)}
               hint="Why it changed — this is kept" />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving || code === unit.status_code}>
          {saving ? 'Saving…' : 'Update status'}
        </button>
      </div>
    </form>
  )
}

function History({ unitId }) {
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/units/${unitId}/history`), [unitId])
  return (
    <section className="panel">
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">Nothing recorded yet.</p>}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr><th>When</th><th>From</th><th>To</th><th>By</th>
                  <th>Remarks</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? i}>
                  <td>{day(r.changed_at)}</td>
                  <td>{r.from_status ? <UnitStatus code={r.from_status} /> : '—'}</td>
                  <td><UnitStatus code={r.to_status} /></td>
                  <td>{r.changed_by || '—'}</td>
                  <td>{r.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </section>
  )
}

function Keys({ unitId }) {
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/units/${unitId}/keys`), [unitId])
  return (
    <section className="panel">
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">No keys handed out.</p>}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr><th>To</th><th>Out</th><th className="num">Keys</th>
                  <th>Receipt / amount</th><th>Purpose</th><th>Returned</th></tr>
            </thead>
            <tbody>
              {rows.map((k) => (
                <tr key={k.id}>
                  <td>{k.to_holder}</td>
                  <td>{day(k.handed_at)}</td>
                  <td className="num">{k.no_of_keys}</td>
                  <td>{k.receipt_ref} <Money value={k.amount} /></td><td>{k.purpose || '—'}</td>
                  <td>{k.returned_at ? day(k.returned_at)
                    : <span className="warn">still out</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </section>
  )
}

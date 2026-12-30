import ReportLinks from '../components/ReportLinks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, day } from '../lib/api'
import { CodeName,
  CodeSelect, Confirm, Empty, Fieldset, Input, Notice, Pill, Resource,
  useAsync, useRegister, useSave,
} from '../components/ui'
import { today } from '../lib/dates'
import { useAuth } from '../lib/useAuth'

/**
 * Residents, dependents, vehicles and moving out, on one screen.
 *
 * The resident is picked once and the dependents and vehicles sit
 * underneath, so nobody re-searches for the person they were just looking at.
 */

/** A blank form field becomes null, so the API sees "not given". */
const nul = (v) => (v === '' || v === undefined ? null : v)
const whole = (v) => (v === '' || v === undefined ? null : Number(v))

export default function Residents() {
  const { can } = useAuth()
  const [q, setQ] = useState('')
  const [activeOnly, setActiveOnly] = useState(true)
  // The filters only take effect on submit, so typing never fires a request.
  const [applied, setApplied] = useState({ q: '', activeOnly: true })
  const [selected, setSelected] = useState(null)

  const [state, retry, pager, resetPage] = useRegister('/api/v1/residents', {
    q: applied.q, active_only: applied.activeOnly,
  })

  return (
    <div className="page">
      <header className="page-head">
        <h1>Residents</h1>
        <p className="muted">
          The people living in a unit, their dependents and their vehicles.
        </p>
      </header>
      <ReportLinks names={['Resident information', 'Resident parking', 'Parking and sticker number', 'Parking summary']}/>

      <form className="toolbar row gap" onSubmit={(e) => {
        e.preventDefault(); resetPage()
        setApplied({ q: q.trim(), activeOnly })
      }}>
        <Input label="Name contains" value={q}
               onChange={(e) => setQ(e.target.value)} />
        <label className="check">
          <input type="checkbox" checked={activeOnly}
                 onChange={(e) => setActiveOnly(e.target.checked)} />
          Only people living here now
        </label>
        <button type="submit">Search</button>
      </form>

      {can('writeMasters') && <Register onSaved={retry} />}

      <section className="panel">
        <header className="panel-head"><h2>Residents</h2></header>
        {pager}
      <Resource state={state} onRetry={retry}
          empty={<Empty title="No residents found"
                        hint="Try a shorter name, or untick the filter." />}>
          {(rows) => (
            <table className="table compact">
              <thead>
                <tr>
                  <th>Resident</th><th>Arabic name</th><th>Unit</th>
                  <th>Lease</th><th>Tenant</th><th>Phone</th><th>Arrived</th>
                  <th className="num">Dependents</th>
                  <th className="num">Vehicles</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.resident_id}
                      className={selected?.resident_id === r.resident_id ? 'on' : ''}>
                    <td>
                      <button type="button" className="plain"
                              onClick={() => setSelected(r)}>
                        {r.resident_name}
                      </button>
                    </td>
                    <td dir="rtl">{r.name_ar || '—'}</td>
                    <td className="mono">{r.unit_no || '—'}</td>
                    <td className="mono">
                      {r.lease_ref
                        ? <Link to={`/leases/${r.lease_ref}`}>{r.lease_ref}</Link>
                        : '—'}
                    </td>
                    <td>{r.tenant_name || r.tenant_ref || '—'}</td>
                    <td>{r.phone || '—'}</td>
                    <td>{day(r.date_arrived)}</td>
                    <td className="num">{r.dependents ?? 0}</td>
                    <td className="num">{r.vehicles ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Resource>
      </section>

      {selected && (
        <Selected key={selected.resident_id} resident={selected}
                  onChanged={retry} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}

const BLANK_RESIDENT = {
  lease_id: '', first_name: '', unit_id: '', tenant_id: '',
  second_name: '', third_name: '', family_name: '', name_ar: '',
  nationality_code: '', religion: '', id_type: '', id_no: '', language: '',
  date_arrived: '', phone: '', extension: '', fax: '', remarks: '',
}

function Register({ onSaved }) {
  const [form, setForm] = useState(BLANK_RESIDENT)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error, done } = useSave(async () => {
    const body = { lease_id: Number(form.lease_id), first_name: form.first_name }
    for (const k of ['second_name', 'third_name', 'family_name', 'name_ar',
      'nationality_code', 'religion', 'id_type', 'id_no', 'language',
      'date_arrived', 'phone', 'extension', 'fax', 'remarks']) {
      body[k] = nul(form[k])
    }
    body.unit_id = whole(form.unit_id)
    body.tenant_id = whole(form.tenant_id)
    await api.post('/api/v1/residents', body)
    setForm(BLANK_RESIDENT)
    onSaved()
  })

  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); save() }}>
      <header className="panel-head"><h2>Register a resident</h2></header>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Resident registered.</Notice>}
      <Fieldset legend="Where they live" cols={3}>
        <Input label="Lease ID" type="number" min="1" value={form.lease_id}
               onChange={set('lease_id')} required />
        <Input label="Unit ID" type="number" min="1" value={form.unit_id}
               onChange={set('unit_id')} />
        <Input label="Tenant ID" type="number" min="1" value={form.tenant_id}
               onChange={set('tenant_id')}
               hint="Leave blank — it defaults to the lease's tenant" />
      </Fieldset>
      <Fieldset legend="Name" cols={3}>
        <Input label="First name" value={form.first_name}
               onChange={set('first_name')} required />
        <Input label="Second name" value={form.second_name}
               onChange={set('second_name')} />
        <Input label="Third name" value={form.third_name}
               onChange={set('third_name')} />
        <Input label="Family name" value={form.family_name}
               onChange={set('family_name')} />
        <Input label="Name (Arabic)" dir="rtl" value={form.name_ar}
               onChange={set('name_ar')} />
      </Fieldset>
      <Fieldset legend="Identity and contact">
        <Input label="Nationality code" value={form.nationality_code}
               onChange={set('nationality_code')} />
        <Input label="Religion" value={form.religion}
               onChange={set('religion')} />
        <CodeSelect label="ID type" domain="id_type" value={form.id_type}
                    onChange={set('id_type')} />
        <Input label="ID number" value={form.id_no} onChange={set('id_no')} />
        <Input label="Language" value={form.language}
               onChange={set('language')} />
        <Input label="Date arrived" type="date" value={form.date_arrived}
               onChange={set('date_arrived')} />
        <Input label="Phone" value={form.phone} onChange={set('phone')} />
        <Input label="Extension" value={form.extension}
               onChange={set('extension')} />
        <Input label="Fax" value={form.fax} onChange={set('fax')} />
        <Input label="Resident remarks" value={form.remarks}
               onChange={set('remarks')} />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Register resident'}
        </button>
      </div>
    </form>
  )
}

function Selected({ resident, onChanged, onClose }) {
  const { can } = useAuth()
  const [confirming, setConfirming] = useState(false)
  const [dateLeft, setDateLeft] = useState(today())
  const [moved, setMoved] = useState(false)
  const { save, saving, error } = useSave(async () => {
    await api.post(`/api/v1/residents/${resident.resident_id}/move-out`,
      { date_left: dateLeft })
    setConfirming(false)
    setMoved(true)
    onChanged()
  })

  return (
    <>
      <section className="panel">
        <header className="panel-head row">
          <h2>{resident.resident_name}</h2>
          <button type="button" className="ghost" onClick={onClose}>Close</button>
        </header>
        {error && <Notice kind="error">{error}</Notice>}
        {moved && <Notice kind="success">Moved out on {day(dateLeft)}.</Notice>}
        {can('writeMasters') && (
          <div className="toolbar row gap pad">
            <Input label="Date left" type="date" value={dateLeft}
                   onChange={(e) => setDateLeft(e.target.value)} />
            <button type="button" className="danger" disabled={!dateLeft}
                    onClick={() => setConfirming(true)}>
              Move out
            </button>
          </div>
        )}
        {/* The row stays after a move-out: who lived where, and when, is the
            history the office is asked about years later. */}
        <p className="muted small pad">
          Moving out records the date they left. The resident stays on file.
        </p>
      </section>
      <Confirm open={confirming} danger title="Move this resident out?"
               confirmLabel={saving ? 'Saving…' : 'Move out'}
               body={<p>{resident.resident_name} will be recorded as having
                 left on {day(dateLeft)}.</p>}
               onConfirm={save} onCancel={() => setConfirming(false)} />
      <Dependents resident={resident} onChanged={onChanged} />
      <Vehicles resident={resident} onChanged={onChanged} />
    </>
  )
}

const BLANK_DEPENDENT = {
  name: '', name_ar: '', birth_date: '', birth_date_hijri: '',
  relationship: '', gender: '', nationality_code: '', language: '',
  school_org: '',
}

function Dependents({ resident, onChanged }) {
  const { can } = useAuth()
  const id = resident.resident_id
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/residents/${id}/dependents`)
      .then((b) => b.items ?? b), [id])
  const [form, setForm] = useState(BLANK_DEPENDENT)
  const [removing, setRemoving] = useState(null)
  const [removeError, setRemoveError] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const { save, saving, error, done } = useSave(async () => {
    const body = {}
    for (const [k, v] of Object.entries(form)) body[k] = nul(v)
    body.name = form.name
    await api.post(`/api/v1/residents/${id}/dependents`, body)
    setForm(BLANK_DEPENDENT)
    retry()
    onChanged()
  })

  const remove = async () => {
    try {
      await api.del(`/api/v1/dependents/${removing.dependent_id}`)
      setRemoveError(null)
      retry()
      onChanged()
    } catch (err) {
      setRemoveError(err.message)
    }
    setRemoving(null)
  }

  return (
    <section className="panel">
      <header className="panel-head"><h2>Dependents</h2></header>
      {removeError && <Notice kind="error">{removeError}</Notice>}
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">No dependents on record.</p>}>
        {(rows) => (
          <table className="table compact">
            <thead>
              <tr>
                <th>#</th><th>Name</th><th>Arabic name</th><th>Born</th>
                <th>Relationship</th><th>Gender</th><th>Nationality</th>
                <th>Language</th><th>School / organisation</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.dependent_id}>
                  <td className="num">{d.seq}</td>
                  <td>{d.name}</td>
                  <td dir="rtl">{d.name_ar || '—'}</td>
                  <td>{day(d.birth_date)}</td>
                  <td><CodeName domain="relationship" code={d.relationship} /></td>
                  <td>{d.gender || '—'}</td>
                  <td>{d.nationality_code || '—'}</td>
                  <td>{d.language || '—'}</td>
                  <td>{d.school_org || '—'}</td>
                  <td>
                    {can('writeMasters') && (
                      <button type="button" className="danger"
                              onClick={() => setRemoving(d)}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>

      {can('writeMasters') && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
          {error && <Notice kind="error">{error}</Notice>}
          {done && <Notice kind="success">Dependent added.</Notice>}
          <Fieldset legend="Add dependent" cols={3}>
            <Input label="Dependent name" value={form.name}
                   onChange={set('name')} required />
            <Input label="Dependent name (Arabic)" dir="rtl" value={form.name_ar}
                   onChange={set('name_ar')} />
            <CodeSelect label="Relationship" domain="relationship"
                        value={form.relationship}
                        onChange={set('relationship')} />
            <Input label="Birth date" type="date" value={form.birth_date}
                   onChange={set('birth_date')} />
            <Input label="Birth date (Hijri)" value={form.birth_date_hijri}
                   onChange={set('birth_date_hijri')} />
            <Input label="Gender" as="select" value={form.gender}
                   onChange={set('gender')}>
              <option value="">—</option>
              <option value="M">Male</option>
              <option value="F">Female</option>
            </Input>
            <Input label="Dependent nationality" value={form.nationality_code}
                   onChange={set('nationality_code')} />
            <Input label="Dependent language" value={form.language}
                   onChange={set('language')} />
            <Input label="School or organisation" value={form.school_org}
                   onChange={set('school_org')} />
          </Fieldset>
          <div className="form-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Add dependent'}
            </button>
          </div>
        </form>
      )}

      <Confirm open={!!removing} danger title="Delete this dependent?"
               confirmLabel="Delete" onConfirm={remove}
               onCancel={() => setRemoving(null)}
               body={<p>{removing?.name} will be removed from this resident.</p>} />
    </section>
  )
}

const BLANK_VEHICLE = {
  registration: '', manufacturer: '', model_type: '', make_year: '',
  colour: '', permit_id: '', remarks: '',
}

/**
 * A vehicle carries no parking fields of its own. `permit_id` points at the
 * parking permit, which is the record of a bay being held and a deposit taken;
 * a vehicle with no permit simply has no space.
 */
function Vehicles({ resident, onChanged }) {
  const { can } = useAuth()
  const id = resident.resident_id
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/vehicles?resident_id=${id}`)
      .then((b) => b.items ?? b), [id])
  const [form, setForm] = useState(BLANK_VEHICLE)
  const [retiring, setRetiring] = useState(null)
  const [retireError, setRetireError] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const { save, saving, error, done } = useSave(async () => {
    await api.post('/api/v1/vehicles', {
      lease_id: resident.lease_id,
      resident_id: id,
      registration: form.registration,
      manufacturer: nul(form.manufacturer),
      model_type: nul(form.model_type),
      make_year: whole(form.make_year),
      colour: nul(form.colour),
      permit_id: whole(form.permit_id),
      remarks: nul(form.remarks),
    })
    setForm(BLANK_VEHICLE)
    retry()
    onChanged()
  })

  const retire = async () => {
    try {
      await api.post(`/api/v1/vehicles/${retiring.vehicle_id}/retire`)
      setRetireError(null)
      retry()
      onChanged()
    } catch (err) {
      setRetireError(err.message)
    }
    setRetiring(null)
  }

  return (
    <section className="panel">
      <header className="panel-head"><h2>Vehicles</h2></header>
      {retireError && <Notice kind="error">{retireError}</Notice>}
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">No vehicles registered.</p>}>
        {(rows) => (
          <table className="table compact">
            <thead>
              <tr>
                <th>Registration</th><th>Make</th><th>Model</th><th>Year</th>
                <th>Colour</th><th>Permit</th><th>Status</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.vehicle_id}>
                  <td className="mono">{v.registration}</td>
                  <td>{v.manufacturer || '—'}</td>
                  <td>{v.model_type || '—'}</td>
                  <td>{v.make_year || '—'}</td>
                  <td>{v.colour || '—'}</td>
                  <td>{can('handOverKeys') && v.status_code==='A' && <a href={`/parking?lease=${v.lease_id}&plate=${encodeURIComponent(v.registration)}`}>New sticker </a>}{v.permit_id ?? <span className="muted">no space</span>}</td>
                  <td>
                    <Pill tone={v.status_code === 'A' ? 'good' : 'neutral'}>
                      {v.status_code === 'A' ? 'Active' : v.status_code || '—'}
                    </Pill>
                  </td>
                  <td>
                    {can('writeMasters') && v.status_code === 'A' && (
                      <button type="button" className="ghost"
                              onClick={() => setRetiring(v)}>Retire</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>

      {can('writeMasters') && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
          {error && <Notice kind="error">{error}</Notice>}
          {done && <Notice kind="success">Vehicle registered.</Notice>}
          <Fieldset legend="Register a vehicle" cols={3}>
            <Input label="Registration" value={form.registration}
                   onChange={set('registration')} required />
            <Input label="Manufacturer" value={form.manufacturer}
                   onChange={set('manufacturer')} />
            <Input label="Model" value={form.model_type}
                   onChange={set('model_type')} />
            <Input label="Make year" type="number" min="1900"
                   value={form.make_year} onChange={set('make_year')} />
            <Input label="Colour" value={form.colour}
                   onChange={set('colour')} />
            <Input label="Permit ID" type="number" min="1"
                   value={form.permit_id} onChange={set('permit_id')}
                   hint="Only if a bay has been issued" />
            <Input label="Vehicle remarks" value={form.remarks}
                   onChange={set('remarks')} />
          </Fieldset>
          <div className="form-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Register vehicle'}
            </button>
          </div>
        </form>
      )}

      <Confirm open={!!retiring} danger title="Retire this vehicle?"
               confirmLabel="Retire" onConfirm={retire}
               onCancel={() => setRetiring(null)}
               body={<p>{retiring?.registration} will no longer be an active
                 vehicle for this resident.</p>} />
    </section>
  )
}

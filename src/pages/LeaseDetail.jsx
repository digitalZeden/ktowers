import {bothDates,hijri,today} from '../lib/dates'
import ContractSettings, { DiaryNote } from '../components/ContractSettings'
import { AttachmentActions, Upload } from '../components/Attachments'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import {
  CodeSelect, Confirm, Fieldset, Input, LeaseStatus, Money, Notice, Pill,
  Resource, useAsync, useSave,
} from '../components/ui'
import { needsAnother, useAuth } from '../lib/useAuth'

const TABS = [
  ['summary', 'Summary'], ['units', 'Units'], ['rent', 'Rent'],
  ['deposits', 'Deposits'], ['diary', 'Diary'], ['documents', 'Documents'],
  ['settings','Contract settings'], ['workflow', 'Workflow'],
]

export default function LeaseDetail() {
  const { ref } = useParams()
  const [tab, setTab] = useState(window.location.hash === '#documents' ? 'documents' : 'summary')
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/leases/${ref}`), [ref])

  return (
    <div className="page">
      <Resource state={state} onRetry={retry}>
        {(lease) => (
          <>
            <header className="page-head row">
              <div>
                <h1 className="mono">{lease.lease_ref}</h1>
                <p className="muted">
                  {lease.tenant_name || lease.tenant_ref} · {lease.property_id}
                </p>
              </div>
              <div className="row gap">
                {!lease.is_editable && <Pill tone="neutral">Locked</Pill>}
                <LeaseStatus code={lease.status_code} />
              </div>
            </header>

            <nav className="tabs">
              {TABS.map(([key, label]) => (
                <button key={key} className={tab === key ? 'on' : ''}
                        onClick={() => setTab(key)}>{label}</button>
              ))}
            </nav>

            {tab === 'summary' && <Summary lease={lease} />}
            {tab === 'units' && <Units lease={lease} onChanged={retry} />}
            {tab === 'rent' && <Rent lease={lease} onChanged={retry} />}
            {tab === 'deposits' && <Deposits lease={lease} onChanged={retry} />}
            {tab === 'diary' && <Diary leaseId={lease.lease_id} />}
            {tab === 'documents' && <Documents lease={lease} />}
            {tab === 'settings' && <ContractSettings lease={lease} onSaved={retry} />}
            {tab === 'workflow' && <Workflow lease={lease} onChanged={retry} />}
          </>
        )}
      </Resource>
    </div>
  )
}

function Fact({ label, value }) {
  return <div className="fact"><dt>{label}</dt><dd>{value || '—'}</dd></div>
}

function Summary({ lease }) {
  return (
    <div className="grid cols-2">
      <section className="panel">
        <header className="panel-head"><h2>Term</h2></header>
        <dl className="facts">
          <Fact label="Rent frequency" value={lease.billing_months ? 'Every '+lease.billing_months+' month(s)' : 'Payment scheme'} />
          <Fact label="Automatic issue from" value={lease.automatic_from || 'Manual'} />
          <Fact label="Proposed termination" value={bothDates(lease.proposed_termination_date)} />
          <Fact label="Start date" value={bothDates(lease.start_date)} />
          <Fact label="Activity date" value={bothDates(lease.activity_date)} />
          <Fact label="Term sheet" value={bothDates(lease.term_sheet_date)} />
          <Fact label="Opening date" value={bothDates(lease.opening_date)} />
          <Fact label="Activity" value={lease.activity} />
          <Fact label="Male / female / disabled" value={[lease.count_male,lease.count_female,lease.count_handicap].map(n=>n ?? '-').join(' / ')} />
          <Fact label="Commences" value={day(lease.commencement_date)} />
          <Fact label="Commences (Hijri)"
                value={lease.commencement_date_hijri || hijri(lease.commencement_date)} />
          <Fact label="Expires" value={day(lease.expiry_date)} />
          <Fact label="Expires (Hijri)" value={lease.expiry_date_hijri || hijri(lease.expiry_date)} />
          <Fact label="Period"
                value={lease.lease_period_months
                  ? `${lease.lease_period_months} months` : null} />
          <Fact label="Type" value={lease.lease_type} />
          <Fact label="VAT" value={lease.has_vat ? 'Charged' : 'Not charged'} />
          <Fact label="Area" value={lease.leased_area_sqm
            ? `${lease.leased_area_sqm} m²` : null} />
          <Fact label="Terminated" value={bothDates(lease.terminated_date)} />
          {lease.ending_on && <Fact label="Will end on" value={bothDates(lease.ending_on)} />}
        </dl>
      </section>
      <section className="panel">
        <header className="panel-head"><h2>Registration and trail</h2></header>
        <dl className="facts">
          <Fact label="Ejar contract" value={lease.ejar_contract_id} />
          <Fact label="Set up by" value={lease.setup_by} />
          <Fact label="Approved by" value={lease.approved_by} />
          <Fact label="Approved at" value={day(lease.approved_at)} />
          <Fact label="Created" value={day(lease.created_at)} />
          <Fact label="Created by" value={lease.created_by} />
          <Fact label="Eligible for ERP"
                value={lease.is_visible_to_erp ? 'Yes' : 'No'} />
          <Fact label="Previous lease" value={lease.previous_lease_id} />
        </dl>
      </section>
      {lease.remarks && (
        <section className="panel">
          <header className="panel-head"><h2>Remarks</h2></header>
          <p className="pad">{lease.remarks}</p>
        </section>
      )}
      {lease.is_editable && <Readiness problems={lease.readiness} />}
    </div>
  )
}

/** The Lease Units side-screen. A unit leaves a lease by being terminated,
 *  never by being deleted, so the history stays answerable. */
function Readiness({ problems }) {
  return (
    <section className="panel">
      <header className="panel-head"><h2>Approval checklist</h2></header>
      {problems.length ? <ul className="checklist">{problems.map(problem =>
        <li key={problem}>{problem}</li>)}</ul> :
        <p className="pad">All required details are present.</p>}
    </section>
  )
}

function Units({ lease, onChanged }) {
  const [editing, setEditing] = useState(null)
  const { can } = useAuth()
  const [adding, setAdding] = useState(false)
  const units = lease.units || []
  const [ending,setEnding] = useState(null)
  const {save,saving,error} = useSave(async (unit,details)=>{
    const url = `/api/v1/leases/${lease.lease_ref}/units/${unit.unit_id}`
    if (details) await api.post(url+'/terminate', details)
    else await api.del(url)
    setEnding(null)
    onChanged()
  })

  return (
    <section className="panel">
      <header className="panel-head">
        <h2>Units ({units.length})</h2>
        {can('writeMasters') && lease.is_editable && (
          <button className="ghost" onClick={() => setAdding(!adding)}>
            {adding ? 'Close' : 'Add unit'}
          </button>
        )}
      </header>
      {adding && <AddUnit lease={lease} onDone={() => {
        setAdding(false); onChanged()
      }} />}
      {editing && <UnitRent key={editing.unit_id} unit={editing} lease={lease} onClose={() => setEditing(null)}
                            onChanged={onChanged} />}
      {error && <Notice kind="error">{error}</Notice>}
      {ending && <TerminateForm onSubmit={data=>save(ending,data)} onCancel={()=>setEnding(null)} unit={ending}/>}
      {units.length === 0
        ? <p className="muted pad">No units on this lease.</p>
        : (
          <table className="table">
            <thead>
              <tr>
                <th>Unit</th><th>Store name</th><th>Usage</th>
                <th className="num">Annual rent</th>
                <th className="num">Area</th><th>Given up</th><th />
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.unit_id}>
                  <td className="mono">{u.unit_no || u.unit_id}</td>
                  <td>{u.store_name}</td>
                  <td>{u.usage_code || '—'}</td>
                  <td className="num"><Money value={u.annual_rent} /></td>
                  <td className="num">{u.leased_area ?? '—'}</td>
                  <td>
                    {u.terminated_date
                      ? <span className="muted">
                          {day(u.terminated_date)}
                          {u.termination_reason ? ` — ${u.termination_reason}` : ''}
                        </span>
                      : '—'}
                  </td>
                  <td>{can('writeMasters') && lease.is_editable && !u.terminated_date &&
                    <button className="btn" onClick={() => { setAdding(false); setEditing(u) }}>
                      {u.annual_rent == null ? 'Set unit rent' : 'Edit unit rent'}
                    </button>}
                    {can('writeMasters') && lease.is_editable && <button className="ghost" disabled={saving}
                      onClick={()=>window.confirm('Remove this unit from the draft?') && save(u)}>Remove unit</button>}
                    {can('approve') && lease.status_code==='A' && !u.terminated_date &&
                      units.filter(item=>!item.terminated_date).length>1 &&
                      <button className="ghost" onClick={()=>setEnding(u)}>Release unit</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
    </section>
  )
}

function UnitRent({ lease, unit, onClose, onChanged }) {
  const [suggestion] = useAsync(signal =>
    api.get(`/api/v1/leases/${lease.lease_ref}/units/${unit.unit_id}/rent-suggestion`, { signal }),
    [lease.lease_ref, unit.unit_id])
  const [rent, setRent] = useState(unit.annual_rent ?? '')
  const [area, setArea] = useState(unit.leased_area ?? '')
  const { save, saving, error } = useSave(async () => {
    await api.put(`/api/v1/leases/${lease.lease_ref}/units/${unit.unit_id}/rent`,
      { annual_rent: rent, leased_area: area || null })
    onChanged()
  })
  return (
    <form className="form" onSubmit={e => { e.preventDefault(); save() }}>
      <Notice kind="error">{error}</Notice>
      {suggestion.data?.suggested_annual_rent != null &&
        <p>Local rate for {suggestion.data.tenant_basis} tenants · <Money value={suggestion.data.suggested_annual_rent} />{' '}
          <button type="button" className="btn" onClick={() => setRent(suggestion.data.suggested_annual_rent)}>Use rate</button>
        </p>}
      <Fieldset legend={`Rent for unit ${unit.unit_no}`}>
        <Input label="Annual unit rent" type="number" step="0.01" min="0" required
               value={rent} onChange={e => setRent(e.target.value)} />
        <Input label="Leased area (m²)" type="number" step="0.01" min="0"
               value={area} onChange={e => setArea(e.target.value)} />
      </Fieldset>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="submit" disabled={saving}>Save unit rent</button>
      </div>
    </form>
  )
}

function AddUnit({ lease, onDone }) {
  const [query, setQuery] = useState('')
  const [options, retry] = useAsync(signal => {
    const params = new URLSearchParams({
      property_id: lease.property_id, status_code: 'V', lettable_only: 'true', q: query, limit: '50',
    })
    return api.get(`/api/v1/units?${params}`, { signal })
  }, [lease.property_id, query])
  const [form, setForm] = useState({
    unit_id: '', store_name: '', usage_code: '', mobile_no: '',
    is_common_area: false,
  })
  const set = (k) => (e) => setForm({
    ...form,
    [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
  })
  const { save, saving, error } = useSave(async () => {
    await api.post(`/api/v1/leases/${lease.lease_ref}/units`, {
      unit_id: Number(form.unit_id),
      store_name: form.store_name,
      usage_code: form.usage_code || null,
      mobile_no: form.mobile_no || null,
      is_common_area: form.is_common_area,
    })
    onDone()
  })
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      <Fieldset legend="Add a unit">
        <Input label="Find vacant unit" value={query} placeholder="Number or description"
               onChange={e => { setQuery(e.target.value); setForm({ ...form, unit_id: '' }) }} />
        <Resource state={options} onRetry={retry}>
          {({ items, page }) => (
            <Input label="Unit" as="select" required value={form.unit_id}
                   hint={page.total > items.length ? 'Showing the first 50 matches. Refine the search.' : ''}
                   onChange={e => {
                     const unit = items.find(item => String(item.unit_id) === e.target.value)
                     setForm({ ...form, unit_id: e.target.value, usage_code: unit?.usage_code || '' })
                   }}>
              <option value="">{items.length ? 'Choose a unit' : 'No vacant units found'}</option>
              {items.map(unit => <option key={unit.unit_id} value={unit.unit_id}>
                {unit.unit_no} {unit.description_en || ''}
              </option>)}
            </Input>
          )}
        </Resource>
        <Input label="Store name" value={form.store_name}
               onChange={set('store_name')} required />
        <CodeSelect label="Usage" domain="usage_type" value={form.usage_code}
                    onChange={set('usage_code')} />
        <Input label="Mobile" value={form.mobile_no}
               onChange={set('mobile_no')} />
      </Fieldset>
      <div className="form-actions">
        <label className="check">
          <input type="checkbox" checked={form.is_common_area}
                 onChange={set('is_common_area')} /> Common area
        </label>
        <button type="submit" disabled={saving || !form.unit_id || options.loading}>
          {saving ? 'Adding…' : 'Add unit'}
        </button>
      </div>
    </form>
  )
}

/** The Rent Detail side-screen. */
function Rent({ lease, onChanged }) {
  const { can } = useAuth()
  const rent = lease.rent || {}
  const editable = can('writeMasters') && lease.is_editable
  const [form, setForm] = useState({
    payment_scheme_code: rent.payment_scheme_code ?? '',
    annual_rent: rent.annual_rent ?? '',
    cam_charge: rent.cam_charge ?? '',
    service_charges: rent.service_charges ?? '',
    utility_charges: rent.utility_charges ?? '',
    security_deposit: rent.security_deposit ?? '',
    last_month_rent: rent.last_month_rent ?? '',
    management_fee: rent.management_fee ?? '',
    parking_fee: rent.parking_fee ?? '',
    lump_sum_amount: rent.lump_sum_amount ?? '',
    one_time_amount: rent.one_time_amount ?? '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error, done } = useSave(async () => {
    const body = {}
    for (const [k, v] of Object.entries(form)) body[k] = v === '' ? null : v
    await api.put(`/api/v1/leases/${lease.lease_ref}/rent`, body)
    onChanged()
  })

  return (
    <form className="form panel"
          onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">Rent saved.</Notice>}
      <Fieldset legend="Rent">
        <SchemeSelect value={form.payment_scheme_code}
                      onChange={set('payment_scheme_code')}
                      disabled={!editable} />
        <Input label="Annual rent" type="number" step="0.01"
               value={form.annual_rent} onChange={set('annual_rent')}
               disabled={!editable} />
      </Fieldset>
      <Fieldset legend="Charges" cols={3}>
        <Input label="CAM" type="number" step="0.01" value={form.cam_charge}
               onChange={set('cam_charge')} disabled={!editable} />
        <Input label="Service charges" type="number" step="0.01"
               value={form.service_charges} onChange={set('service_charges')}
               disabled={!editable} />
        <Input label="Utilities" type="number" step="0.01"
               value={form.utility_charges} onChange={set('utility_charges')}
               disabled={!editable} />
        <Input label="Management fee" type="number" step="0.01"
               value={form.management_fee} onChange={set('management_fee')}
               disabled={!editable} />
        <Input label="Lump sum" type="number" step="0.01"
               value={form.lump_sum_amount} onChange={set('lump_sum_amount')}
               disabled={!editable} />
        <Input label="One-time" type="number" step="0.01"
               value={form.one_time_amount} onChange={set('one_time_amount')}
               disabled={!editable} />
      </Fieldset>
      <Fieldset legend="Held, not earned" cols={3}>
        <Input label="Security deposit" type="number" step="0.01"
               value={form.security_deposit} onChange={set('security_deposit')}
               disabled={!editable}
               hint="Refundable — returned at move-out" />
        <Input label="Last month rent" type="number" step="0.01"
               value={form.last_month_rent} onChange={set('last_month_rent')}
               disabled={!editable} />
        <Input label="Parking fee" type="number" step="0.01"
               value={form.parking_fee} onChange={set('parking_fee')}
               disabled={!editable}
               hint="Refundable — one per space taken" />
      </Fieldset>
      {editable && (
        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save rent'}
          </button>
        </div>
      )}
    </form>
  )
}

/** The payment schemes, from their own endpoint: a scheme is a set of
 *  instalment lines, not a flat code, so it is not in the code sets. */
function SchemeSelect({ value, onChange, disabled }) {
  const [state] = useAsync(() => api.get('/api/v1/leases/schemes'))
  const schemes = state.data || []
  return (
    <Input label="Payment scheme" as="select" value={value ?? ''}
           onChange={onChange} disabled={disabled}>
      <option value="">—</option>
      {schemes.map((s) => (
        <option key={s.code} value={s.code} disabled={!s.is_billable}>
          {s.name}
        </option>
      ))}
    </Input>
  )
}

/**
 * Deposits are money held, not money earned. Showing what is outstanding
 * beside what was taken is the whole point: the outstanding figure is what
 * the company still owes this tenant back.
 */
function Deposits({ lease, onChanged }) {
  const { can } = useAuth()
  const [adding, setAdding] = useState(false)
  const [refunding, setRefunding] = useState(null)
  const deposits = lease.deposits || []

  return (
    <section className="panel">
      <header className="panel-head"><h2>Deposits</h2>
        {can('bill') && <button className="btn" onClick={() => setAdding(!adding)}>
          {adding ? 'Cancel' : 'Record deposit'}
        </button>}
      </header>
      {adding && <DepositEntry lease={lease} onChanged={onChanged} />}
      {deposits.length === 0
        ? <p className="muted pad">Nothing held.</p>
        : (
          <table className="table">
            <thead>
              <tr>
                <th>Kind</th><th className="num">Amount</th><th>Received</th>
                <th>Refunded or kept</th><th className="num">Still owed</th><th />
              </tr>
            </thead>
            <tbody>
              {deposits.map((d) => (
                <tr key={d.id}>
                  <td>{d.kind}</td>
                  <td className="num"><Money value={d.amount} /></td>
                  <td>{day(d.received_at)}</td>
                  <td>
                    {d.refunded_at
                      ? `${day(d.refunded_at)} (${d.refunded_amount}) ${d.refund_ref || ''}`
                      : '—'}
                  </td>
                  <td className="num"><Money value={d.outstanding} /></td>
                  <td>
                    {can('bill') && Number(d.outstanding) > 0 && (
                      <button className="ghost"
                              onClick={() => setRefunding(d)}>Refund</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      {refunding && (
        <RefundDeposit lease={lease} deposit={refunding}
                       onClose={() => setRefunding(null)}
                       onDone={() => { setRefunding(null); onChanged() }} />
      )}
    </section>
  )
}

function DepositEntry({ lease, onChanged }) {
  const [kind, setKind] = useState('security')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState('')
  const { save, saving, error } = useSave(async () => {
    await api.post(`/api/v1/leases/${lease.lease_ref}/deposits`, { kind, amount, received_at: date })
    onChanged()
  })
  return <form className="form" onSubmit={e => { e.preventDefault(); save() }}>
    <Notice kind="error">{error}</Notice>
    <p className="muted">A deposit paid on an invoice is recorded by itself. Do not enter it again.</p>
    <Fieldset legend="Deposit received" cols={3}>
      <Input label="Kind" as="select" value={kind} onChange={e => setKind(e.target.value)}>
        {['security', 'last_month', 'parking', 'telephone', 'key', 'misc'].map(k =>
          <option key={k} value={k}>{k.replace('_', ' ')}</option>)}
      </Input>
      <Input type="number" min="0.01" step="0.01" required label="Amount" value={amount} onChange={e => setAmount(e.target.value)} />
      <Input type="date" required label="Received on" value={date} onChange={e => setDate(e.target.value)} />
    </Fieldset>
    <button type="submit" disabled={saving}>Save deposit</button>
  </form>
}

function RefundDeposit({ lease, deposit, onClose, onDone }) {
  const [date, setDate] = useState('')
  const [amount, setAmount] = useState(deposit.outstanding)
  const [remarks, setRemarks] = useState('')
  const { save, saving, error } = useSave(async () => {
    await api.post(
      `/api/v1/leases/${lease.lease_ref}/deposits/${deposit.id}/refund`,
      { amount, refunded_at: date, refund_ref: remarks || null })
    onDone()
  })
  return (
    <form className="form pad" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      <Fieldset legend={`Refund the ${deposit.kind} deposit`}>
        <Input label="Amount" type="number" step="0.01" value={amount}
               onChange={(e) => setAmount(e.target.value)} required
               hint={`At most ${deposit.outstanding}`} />
        <Input label="Refund date" type="date" required value={date} onChange={e => setDate(e.target.value)} />
        <Input label="Refund reference" value={remarks}
               onChange={(e) => setRemarks(e.target.value)} />
      </Fieldset>
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button type="submit" disabled={saving}>
          {saving ? 'Refunding…' : 'Refund'}
        </button>
      </div>
    </form>
  )
}

/** The Lease Diary. Entries are what happened, in order; nothing is edited. */
function Diary({ leaseId }) {
  const [state, retry] = useAsync(
    () => api.get(`/api/v1/leases/${leaseId}/diary`), [leaseId])
  return (
    <section className="panel">
      <header className="panel-head"><h2>Diary</h2></header>
      <DiaryNote leaseId={leaseId} onSaved={retry}/>
      <Resource state={state} onRetry={retry}
        empty={<p className="muted pad">Nothing recorded.</p>}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr><th className="num">#</th><th>Date</th><th>Event</th>
                  <th>Note</th><th>Recorded by</th></tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className="num">{d.event_seq}</td>
                  <td>{day(d.event_date)}</td>
                  <td>{d.event_type}</td>
                  <td>{d.note || '—'}</td>
                  <td>{d.recorded_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Resource>
    </section>
  )
}

/** Document Manager, plus the list of what is still missing. */
function Documents({ lease }) {
  const leaseId = lease.lease_id
  const { can } = useAuth()
  const [adding, setAdding] = useState(false)
  const [docs, retryDocs] = useAsync(
    () => api.get(`/api/v1/leases/${leaseId}/documents`), [leaseId])
  const [missing, retryMissing] = useAsync(
    () => api.get(`/api/v1/leases/${leaseId}/documents/missing`).then(r=>r.missing), [leaseId])

  return (
    <div className="stack">
      {can('writeMasters') && <Upload lease={lease} onChanged={()=>{retryDocs();retryMissing()}}/>}
      <section className="panel">
        <header className="panel-head"><h2>Still needed</h2></header>
        <Resource state={missing} onRetry={retryMissing}
          empty={<p className="muted pad">Nothing outstanding.</p>}>
          {(rows) => (
            <ul className="plain pad">
              {rows.map((m, i) => (
                <li key={i}>{typeof m === 'string' ? m
                  : m.document_type || JSON.stringify(m)}</li>
              ))}
            </ul>
          )}
        </Resource>
      </section>
      <section className="panel">
        <header className="panel-head">
          <h2>On file</h2>
          {can('writeMasters') && (
            <button className="ghost" onClick={() => setAdding(!adding)}>
              {adding ? 'Close' : 'Record a document'}
            </button>
          )}
        </header>
        {adding && <AddDocument leaseId={leaseId} onDone={() => {
          setAdding(false); retryDocs(); retryMissing()
        }} />}
        <Resource state={docs} onRetry={retryDocs}
          empty={<p className="muted pad">No documents.</p>}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr><th>Type</th><th>Title</th><th>Issued</th><th>Expires</th>
                    <th>Uploaded</th><th>Current</th></tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td>{d.document_type}</td>
                    <td>{d.title} {d.size_bytes ? (d.size_bytes/1048576).toFixed(3)+' MB' : ''}
                      <div>{d.remarks}</div><AttachmentActions doc={d} onChanged={()=>{retryDocs();retryMissing()}}/></td>
                    <td>{day(d.issued_date)}</td>
                    <td>{day(d.expiry_date)}</td>
                    <td>{day(d.uploaded_at)} · {d.uploaded_by}</td>
                    <td>{d.is_current ? <Pill tone="good">Current</Pill>
                      : <Pill tone="neutral">Superseded</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Resource>
      </section>
    </div>
  )
}

/** Register an existing reference separately from a stored attachment. */
function AddDocument({ leaseId, onDone }) {
  const [form, setForm] = useState({
    document_type: '', title: '', storage_key: '',
    issued_date: '', expiry_date: '', remarks: '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const { save, saving, error } = useSave(async () => {
    await api.post('/api/v1/documents', {
      lease_id: leaseId,
      document_type: form.document_type,
      title: form.title,
      storage_key: form.storage_key,
      issued_date: form.issued_date || null,
      expiry_date: form.expiry_date || null,
      remarks: form.remarks || null,
    })
    onDone()
  })
  return (
    <form className="form pad" onSubmit={(e) => { e.preventDefault(); save() }}>
      {error && <Notice kind="error">{error}</Notice>}
      <Fieldset legend="Record a document">
        <CodeSelect label="Type" domain="document_type" required
                    value={form.document_type}
                    onChange={set('document_type')} />
        <Input label="Title" value={form.title} onChange={set('title')}
               required />
        <Input label="Where it is kept" value={form.storage_key}
               onChange={set('storage_key')} required
               hint="The path or reference to the scanned file" />
        <Input label="Issued" type="date" value={form.issued_date}
               onChange={set('issued_date')} />
        <Input label="Expires" type="date" value={form.expiry_date}
               onChange={set('expiry_date')}
               hint="Drives the expiring-documents report" />
      </Fieldset>
      <Fieldset legend="Remarks" cols={1}>
        <Input label="Remarks" as="textarea" rows={2} value={form.remarks}
               onChange={set('remarks')} />
      </Fieldset>
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Record document'}
        </button>
      </div>
    </form>
  )
}

/**
 * Change Lease Status, Approve, Renew and Terminate.
 *
 * Approval is for a manager or administrator to give and it is refused on one's own lease by the
 * API, not by hiding a button — a UI check is a courtesy, never the control.
 */
function Workflow({ lease, onChanged }) {
  const { can, user } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(null)
  const [result, setResult] = useState(null)
  const act = async (path, body) => {
    try {
      if (busy) return
      setBusy(true)
      const updated = path === 'withdraw'
        ? await api.del(`/api/v1/leases/${lease.lease_ref}/termination`)
        : await api.post(`/api/v1/leases/${lease.lease_ref}/${path}`, body)
      if (path === 'renew') {
        navigate(`/leases/${updated.lease_ref}`)
        return
      }
      setResult({ kind: 'success', text: 'Done.' })
      onChanged()
    } catch (err) {
      setResult({ kind: 'error', text: err.message })
    } finally {
      setBusy(false)
      setAsking(null)
    }
  }

  return (
    <section className="panel">
      <header className="panel-head"><h2>Workflow</h2></header>
      {result && <Notice kind={result.kind}>{result.text}</Notice>}
      <div className="pad stack">
        <p className="muted">
          Status is <LeaseStatus code={lease.status_code} />.
          {lease.is_editable
            ? ' It can still be changed.'
            : ' It is approved, so the terms are fixed.'}
        </p>
        {lease.ending_on && (
          <Notice kind="info">
            This lease ends on {lease.ending_on}, entered by {lease.ending_by}. It stays active until then.{' '}
            {can('approve') && <button className="link" disabled={busy}
              onClick={() => setAsking('withdraw')}>Withdraw the termination</button>}
          </Notice>
        )}
        <div className="row gap">
          {lease.status_code === 'D' && can('writeMasters') && (
            <button disabled={busy || lease.readiness.length > 0} onClick={() => setAsking('submit')}>
              Submit for approval
            </button>
          )}
          {lease.status_code === 'P' && can('approve') && (
            <>
              {needsAnother(user) && user.username === lease.setup_by ? <span>You set this lease up, so another manager or administrator must approve it.</span> :
                <button disabled={busy} onClick={() => setAsking('approve')}>Approve</button>}
              <button className="ghost"
                      onClick={() => setAsking('reject')}>Reject</button>
            </>
          )}
          {['A','E'].includes(lease.status_code) && (
            <>
              {can('writeMasters') && <button className="ghost"
                      onClick={() => setAsking('renew')}>Renew</button>}
              {lease.status_code==='A' && lease.previous_lease_id && lease.commencement_date > today() &&
                can('approve') && <button className="ghost danger"
                      onClick={() => setAsking('cancel-renewal')}>Cancel renewal</button>}
              {lease.status_code==='A' && can('approve') && <button className="ghost danger"
                      onClick={() => setAsking('terminate')}>Terminate</button>}
            </>
          )}
        </div>
      </div>

      {lease.is_editable && <Readiness problems={lease.readiness} />}
      <Confirm open={asking === 'submit'} title="Submit for approval"
        body="A manager will be asked to approve it. The terms stop being editable once they do."
        confirmLabel="Submit" onCancel={() => setAsking(null)}
        onConfirm={() => act('submit')} />
      <Confirm open={asking === 'approve'} title="Approve this lease"
        body="The terms become fixed and the lease goes live."
        confirmLabel="Approve" onCancel={() => setAsking(null)}
        onConfirm={() => act('approve')} />

      <Confirm open={asking === 'withdraw'} title="Withdraw the termination"
        body="The lease runs on to its normal last day."
        confirmLabel="Withdraw" onCancel={() => setAsking(null)}
        onConfirm={() => act('withdraw')} />

      {asking === 'reject' && (
        <ReasonForm title="Reject" label="Why it is being sent back"
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => act('reject', { reason, return_to_draft: true })} />
      )}
      {asking === 'cancel-renewal' && (
        <ReasonForm title="Cancel renewal"
          label="Why it is cancelled. The old lease stays active to its last day and holds the deposits again."
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => act('cancel-renewal', { reason })} />
      )}
      {asking === 'terminate' && (
        <TerminateForm onCancel={() => setAsking(null)}
          onSubmit={(body) => act('terminate', body)} />
      )}
      {asking === 'renew' && (
        <RenewForm lease={lease} onCancel={() => setAsking(null)}
          onSubmit={(body) => act('renew', body)} />
      )}
    </section>
  )
}

function ReasonForm({ title, label, onSubmit, onCancel }) {
  const [reason, setReason] = useState('')
  return (
    <form className="form pad"
          onSubmit={(e) => { e.preventDefault(); onSubmit(reason) }}>
      <Fieldset legend={title} cols={1}>
        <Input label={label} as="textarea" rows={3} value={reason}
               onChange={(e) => setReason(e.target.value)} required />
      </Fieldset>
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={!reason.trim()}>{title}</button>
      </div>
    </form>
  )
}

function TerminateForm({ onSubmit, onCancel, unit }) {
  const [form, setForm] = useState({
    terminated_date: today(),
    reason: '', remarks: '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return (
    <form className="form pad" onSubmit={(e) => {
      e.preventDefault()
      onSubmit({
        terminated_date: form.terminated_date,
        reason: form.reason,
        remarks: form.remarks || null,
      })
    }}>
      <Notice kind="info">
        {unit ? 'Release only unit '+unit.unit_no+' from this contract.' : 'End this tenancy. With a later date the lease stays active until then. Use Move-outs to settle the balance separately.'}
      </Notice>
      <Fieldset legend="Terminate">
        <Input label="Termination date" type="date" required max={unit ? today() : undefined}
               value={form.terminated_date} onChange={set('terminated_date')} />
        <CodeSelect label="Reason" domain="termination_reason" required
                    value={form.reason} onChange={set('reason')} />
      </Fieldset>
      <Fieldset legend="Remarks" cols={1}>
        <Input label="Remarks" as="textarea" rows={2} value={form.remarks}
               onChange={set('remarks')} />
      </Fieldset>
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="danger"
                disabled={!form.reason.trim()}>Terminate</button>
      </div>
    </form>
  )
}

function RenewForm({ lease, onSubmit, onCancel }) {
  // A renewal starts the day after the current lease ends; anything else
  // leaves a gap or an overlap, and both are arguments later.
  const dayAfter = (d) => {
    if (!d) return ''
    const t = new Date(d)
    t.setUTCDate(t.getUTCDate() + 1)
    return t.toISOString().slice(0, 10)
  }
  const earliestStart = dayAfter(lease.expiry_date)
  const [form, setForm] = useState({
    commencement_date: earliestStart, expiry_date: '',
    commencement_date_hijri: '', expiry_date_hijri: '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const wrong = form.commencement_date && form.expiry_date &&
    form.expiry_date <= form.commencement_date
  return (
    <form className="form pad" onSubmit={(e) => {
      e.preventDefault()
      const body = {
        commencement_date: form.commencement_date,
        expiry_date: form.expiry_date,
      }
      if (form.commencement_date_hijri) {
        body.commencement_date_hijri = form.commencement_date_hijri
      }
      if (form.expiry_date_hijri) body.expiry_date_hijri = form.expiry_date_hijri
      onSubmit(body)
    }}>
      <Fieldset legend="Renew">
        <Input label="New commencement" type="date" min={earliestStart} required
               value={form.commencement_date}
               onChange={set('commencement_date')} />
        <Input label="Commencement (Hijri)"
               value={form.commencement_date_hijri}
               onChange={set('commencement_date_hijri')} />
        <Input label="New expiry" type="date" required value={form.expiry_date}
               onChange={set('expiry_date')}
               error={wrong ? 'The expiry must be after the commencement.' : null} />
        <Input label="Expiry (Hijri)" value={form.expiry_date_hijri}
               onChange={set('expiry_date_hijri')} />
      </Fieldset>
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={wrong || !form.expiry_date}>Renew</button>
      </div>
    </form>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useCompany } from '../lib/company'
import { Fieldset, Input, Notice, Resource, useAsync, useSave } from '../components/ui'

const KINDS = { rent: 'Rent', utilities: 'Utilities', tv: 'TV', security_deposit: 'Security deposit',
  parking: 'Parking deposit', mgmt_fee: 'Management fee', new_contract: 'New contract fee' }
const UNITS = { D: 'days', M: 'months', Y: 'years' }
const newLine = () => ({ description: '', charge_kind: 'rent', amount_pct: '', fixed_amount: '', offset_qty: 0, offset_unit: 'M' })

/** What a company enters before its first property. */
export default function CompanySetup() {
  return <div className="page stack">
    <header className="page-head"><h1>Company Setup</h1>
      <p className="muted">Set these first. Then add your <Link to="/properties">properties</Link> and <Link to="/units">units</Link>. Unit locations and other lists are under <Link to="/codes">Data Code Set</Link>.</p></header>
    <CompanyName />
    <UnitClasses />
    <Plans />
  </div>
}

function CompanyName() {
  const [state, retry] = useAsync(signal => api.get('/api/v1/company/settings', { signal }))
  return <section className="panel"><header className="panel-head"><h2>Company</h2></header>
    <Resource state={state} onRetry={retry}>{d => <CompanyForm start={d} />}</Resource></section>
}

function CompanyForm({ start }) {
  const { reload } = useCompany()
  const [form, setForm] = useState(start)
  const set = key => e => setForm({ ...form, [key]: e.target.value })
  const { save, saving, error, done } = useSave(async () => {
    await api.put('/api/v1/company/settings', { ...form, name_ar: form.name_ar || null })
    reload()
  })
  return <form className="form" onSubmit={e => { e.preventDefault(); save() }}>
    <Fieldset legend="Name and numbers">
      <Input label="Company name" required maxLength="120" value={form.name_en} onChange={set('name_en')} />
      <Input label="Company name (Arabic)" hint="Beside the English name, also on paper" dir="rtl" maxLength="120" value={form.name_ar ?? ''} onChange={set('name_ar')} />
      <Input label="Short mark" required maxLength="3" value={form.mark} onChange={set('mark')} hint="One to three letters, beside the name" />
      <Input label="Invoice numbers begin with" required maxLength="8" pattern="[A-Z0-9]+" value={form.doc_prefix}
        onChange={e => setForm({ ...form, doc_prefix: e.target.value.toUpperCase() })}
        hint={`Numbers look like ${form.doc_prefix || 'DOC'}-${new Date().getFullYear()}-000001. After a change, earlier numbers stay as they are and the count goes on.`} />
    </Fieldset>
    <Notice kind="error">{error}</Notice>{done && <Notice kind="success">Saved.</Notice>}
    <button type="submit" disabled={saving}>Save company</button>
  </form>
}

function UnitClasses() {
  const [state, retry] = useAsync(signal => api.get('/api/v1/rates/classes/all', { signal }))
  const empty = { code: '', name: '', is_active: true, is_new: true }
  const [form, setForm] = useState(empty)
  const { save, saving, error } = useSave(async () => {
    await api.put('/api/v1/rates/classes/' + encodeURIComponent(form.code), { name: form.name, is_active: form.is_active, is_new: !!form.is_new })
    setForm(empty); retry()
  })
  return <section className="panel"><header className="panel-head"><h2>Unit classes</h2></header>
    <p className="muted pad">Units of one class have the same suggested rent, for example a two-bedroom flat.</p>
    <form className="form" onSubmit={e => { e.preventDefault(); save() }}>
      <Fieldset legend="Add or change a class">
        <Input label="Class code" required maxLength="32" pattern="[A-Za-z0-9_\-]+" disabled={!form.is_new} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} />
        <Input label="Class name" required maxLength="160" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        <label className="check"><input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
      </Fieldset>
      <Notice kind="error">{error}</Notice><div className="row"><button type="submit" disabled={saving}>Save class</button>
        {!form.is_new && <button type="button" className="ghost" onClick={() => setForm(empty)}>New class</button>}</div>
    </form>
    <Resource state={state} onRetry={retry} empty={<p className="muted pad">No classes yet.</p>}>{rows =>
      <table className="table"><thead><tr><th>Code</th><th>Name</th><th>Active</th></tr></thead><tbody>{rows.map(r => <tr key={r.code}>
        <td><button type="button" className="link" onClick={() => setForm(r)}>{r.code}</button></td><td>{r.name}</td><td>{r.is_active ? 'Yes' : 'No'}</td></tr>)}</tbody></table>}
    </Resource></section>
}

function Plans() {
  const [state, retry] = useAsync(signal => api.get('/api/v1/payment-plans', { signal }))
  const [plan, setPlan] = useState(null)
  return <section className="panel"><header className="panel-head"><h2>Payment plans</h2>
    <button type="button" onClick={() => setPlan(plan ? null : { code: '', name: '', is_active: true, lines: [newLine()], isNew: true })}>{plan ? 'Close' : 'New plan'}</button></header>
    <p className="muted pad">A plan says when the rent of a lease and its other charges are due.</p>
    {plan && <PlanForm key={plan.code} start={plan} onSaved={() => { setPlan(null); retry() }} />}
    <Resource state={state} onRetry={retry} empty={<p className="muted pad">No plans yet.</p>}>{rows =>
      <table className="table"><thead><tr><th>Code</th><th>Name</th><th>Payments</th><th>Active</th></tr></thead><tbody>{rows.map(r => <tr key={r.code}>
        <td><button type="button" className="link" onClick={() => setPlan(r)}>{r.code}</button></td><td>{r.name}</td><td>{r.lines.length}</td><td>{r.is_active ? 'Yes' : 'No'}</td></tr>)}</tbody></table>}
    </Resource></section>
}

function PlanForm({ start, onSaved }) {
  const [form, setForm] = useState(start)
  const line = (index, key) => e => setForm({ ...form, lines: form.lines.map((l, n) => n === index ? { ...l, [key]: e.target.value } : l) })
  const { save, saving, error } = useSave(async () => {
    await api.put('/api/v1/payment-plans/' + encodeURIComponent(form.code), { name: form.name, is_active: form.is_active, is_new: !!start.isNew,
      lines: form.lines.map(l => ({ ...l, amount_pct: l.amount_pct || null, fixed_amount: l.fixed_amount || null, offset_qty: Number(l.offset_qty) })) })
    onSaved()
  })
  return <form className="form" onSubmit={e => { e.preventDefault(); save() }}>
    <Fieldset legend={start.isNew ? 'New plan' : 'Plan ' + start.code}>
      <Input label="Plan code" required maxLength="20" pattern="[A-Za-z0-9_\-]+" disabled={!start.isNew} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} />
      <Input label="Plan name" required maxLength="160" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
      <label className="check"><input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
    </Fieldset>
    <p className="muted small">Give a percentage or a fixed amount. For rent the percentage is of the yearly rent: 12 monthly payments are 8.333333% each. For everything else it is of the amount on the lease: 100% bills that whole amount each time.</p>
    <table className="table"><thead><tr><th>Payment</th><th>For</th><th>%</th><th>Fixed amount</th><th>Due after the start</th><th></th></tr></thead>
      <tbody>{form.lines.map((l, n) => <tr key={n}>
        <td><input aria-label={`Payment ${n + 1}`} required maxLength="160" value={l.description} onChange={line(n, 'description')} /></td>
        <td><select aria-label={`Payment ${n + 1} is for`} value={l.charge_kind} onChange={line(n, 'charge_kind')}>
          {!KINDS[l.charge_kind] && <option value={l.charge_kind}>{l.charge_kind.replaceAll('_', ' ')}</option>}
          {Object.entries(KINDS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></td>
        <td><input aria-label={`Payment ${n + 1} percentage`} type="number" min="0" max="100" step="0.000001" value={l.amount_pct ?? ''} onChange={line(n, 'amount_pct')} /></td>
        <td><input aria-label={`Payment ${n + 1} fixed amount`} type="number" min="0" step="0.01" value={l.fixed_amount ?? ''} onChange={line(n, 'fixed_amount')} /></td>
        <td><input aria-label={`Payment ${n + 1} is due after`} type="number" min="0" max="600" value={l.offset_qty} onChange={line(n, 'offset_qty')} />
          <select aria-label={`Payment ${n + 1} days, months or years`} value={l.offset_unit} onChange={line(n, 'offset_unit')}>
            {Object.entries(UNITS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></td>
        <td>{form.lines.length > 1 && <button type="button" className="link" onClick={() => setForm({ ...form, lines: form.lines.filter((_, i) => i !== n) })}>Remove</button>}</td>
      </tr>)}</tbody></table>
    <Notice kind="error">{error}</Notice>
    <div className="row"><button type="button" className="ghost" onClick={() => setForm({ ...form, lines: [...form.lines, newLine()] })}>Add a payment</button>
      <button type="submit" disabled={saving}>Save plan</button></div>
  </form>
}

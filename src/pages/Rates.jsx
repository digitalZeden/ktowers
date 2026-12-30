import { useState } from 'react'
import { api } from '../lib/api'
import { Fieldset, Input, Money, Notice, Resource, UnitClassSelect, useAsync, useSave } from '../components/ui'

export default function Rates() {
  const [code, setCode] = useState('')
  return <div className="page">
    <header className="page-head">
      <h1>Rent rates</h1>
      <p className="muted">Set suggested annual rent by class and contract term. Existing signed leases stay unchanged.</p>
    </header>
    <UnitClassSelect value={code} onChange={e => setCode(e.target.value)} />
    {code && <RateHistory key={code} code={code} />}
  </div>
}

function RateHistory({ code }) {
  const [term, setTerm] = useState('12')
  const [basis, setBasis] = useState('new')
  const [date, setDate] = useState('')
  const [amount, setAmount] = useState('')
  const [state, reload] = useAsync(signal =>
    api.get(`/api/v1/rates?class_code=${encodeURIComponent(code)}`, { signal }), [code])
  const { save, saving, error, done } = useSave(async () => {
    await api.post('/api/v1/rates', { class_code: code, term_months: Number(term),
      tenant_basis: basis, effective_from: date, annual_rent: amount })
    setAmount('')
    reload()
  })
  return <section className="stack">
    <form className="form" onSubmit={e => { e.preventDefault(); save() }}>
      <Fieldset legend="Add rate">
        <Input as="select" label="Term in months" value={term} onChange={e => setTerm(e.target.value)}>
          {[1, 3, 6, 12].map(n => <option key={n} value={n}>{n}</option>)}
        </Input>
        <Input as="select" label="Tenant" value={basis} onChange={e => setBasis(e.target.value)}>
          <option value="new">New</option><option value="existing">Existing</option>
        </Input>
        <Input type="date" label="Effective from" required value={date} onChange={e => setDate(e.target.value)} />
        <Input type="number" label="Annual rent (SAR)" required min="0.01" step="0.01" value={amount}
               onChange={e => setAmount(e.target.value)} />
      </Fieldset>
      <Notice kind="error">{error}</Notice>
      {done && <Notice kind="success">Saved to local rates.</Notice>}
      <button type="submit" disabled={saving}>Add rate</button>
    </form>
    <Resource state={state} onRetry={reload} empty={<p>No rates set for this class.</p>}>
      {rows => <table className="table">
        <thead><tr><th>Effective from</th><th>Term</th><th>Tenant</th><th>Annual rent (SAR)</th></tr></thead>
        <tbody>{rows.map(row => <tr key={`${row.effective_from}-${row.term_months}-${row.tenant_basis}`}>
          <td>{row.effective_from}</td><td>{row.term_months} months</td><td>{row.tenant_basis}</td>
          <td><Money value={row.annual_rent} /></td>
        </tr>)}</tbody>
      </table>}
    </Resource>
  </section>
}

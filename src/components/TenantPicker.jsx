import { useState } from 'react'
import { api } from '../lib/api'
import { Resource, useAsync } from './ui'

/** Finds the tenant by name or reference. A lease without one is meaningless,
 *  so this is the first thing the form asks for. */
export default function TenantPicker({ query, onQuery, onPick }) {
  const [term, setTerm] = useState('')
  const [state, retry] = useAsync(
    (signal) => (term.length < 2
      ? Promise.resolve([])
      : api.get(`/api/v1/tenants?q=${encodeURIComponent(term)}&limit=10`, { signal })
          .then((b) => b.items ?? [])),
    [term])

  return (
    <div className="stack">
      <div className="toolbar">
        <input value={query} onChange={(e) => onQuery(e.target.value)}
               placeholder="Tenant name or reference"
               aria-label="Find a tenant"
               onKeyDown={(e) => {
                 if (e.key === 'Enter') { e.preventDefault(); setTerm(query.trim()) }
               }} />
        <button type="button" onClick={() => setTerm(query.trim())}>Find</button>
      </div>
      {term.length === 1 && <span>Enter at least two characters.</span>}
      {term.length >= 2 && (
        <Resource state={state} onRetry={retry}
          empty={<p className="muted">No tenant matches “{term}”.</p>}>
          {(rows) => (
            <ul className="plain">
              {rows.map((t) => (
                <li key={t.tenant_id}>
                  <button type="button" className="ghost"
                          onClick={() => onPick(t)}>
                    {t.display_name}{' '}
                    <span className="mono muted">{t.tenant_ref}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Resource>
      )}
    </div>
  )
}

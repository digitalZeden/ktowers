/**
 * The shared pieces every screen needs.
 *
 * Loading, empty and error are real states with their own components, not an
 * afterthought: a table that renders nothing while it loads and nothing when
 * it is empty leaves the person on the desk unable to tell "no results" from
 * "still working" from "broken".
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, api } from '../lib/api'

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function Empty({ title, hint }) {
  return (
    <div className="state empty">
      <strong>{title}</strong>
      {hint ? <span className="muted">{hint}</span> : null}
    </div>
  )
}

export function Failure({ error, onRetry }) {
  return (
    <div className="state failure" role="alert">
      <strong>{error?.message || 'Something went wrong'}</strong>
      {onRetry ? (
        <button type="button" className="btn ghost" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  )
}

/**
 * Renders the right state for a resource.
 *
 * `empty` is only shown for an actual empty list — not for a null result,
 * which means the request has not finished.
 */
export function Resource({ state, empty, children, onRetry }) {
  if (state.loading) return <Spinner />
  if (state.error) return <Failure error={state.error} onRetry={onRetry} />
  if (Array.isArray(state.data) && state.data.length === 0 && empty) return empty
  if (state.data === null || state.data === undefined) return <Spinner />
  return children(state.data)
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && !error ? <span className="field-hint">{hint}</span> : null}
      {error ? <span className="field-error">{error}</span> : null}
    </label>
  )
}

export function Pill({ tone = 'neutral', children }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

/** Lease status, in the words a person uses rather than a single letter. */
export function LeaseStatus({ code }) {
  const map = {
    D: ['Draft', 'neutral'],
    P: ['Pending approval', 'warn'],
    A: ['Active', 'good'],
    E: ['Expired', 'neutral'],
    T: ['Terminated', 'bad'],
    C: ['Cancelled', 'bad'],
    R: ['Rejected', 'bad'],
  }
  const [label, tone] = map[code] || [code || '—', 'neutral']
  return <Pill tone={tone}>{label}</Pill>
}

export function Money({ value, tone }) {
  const n = Number(value)
  return (
    <span className={`money ${tone || (n < 0 ? 'bad' : '')}`}>
      {value === null || value === undefined || value === ''
        ? '—'
        : n.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
    </span>
  )
}

/** A confirmation the user has to read, for anything that cannot be undone. */
export function Confirm({ open, title, body, confirmLabel, onConfirm, onCancel, danger }) {
  const ref = useRef(null)
  useEffect(() => {
    if (open) ref.current?.focus()
  }, [open])
  if (!open) return null
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        <div className="modal-body">{body}</div>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            ref={ref}
            type="button"
            className={`btn ${danger ? 'danger' : 'primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

/** A banner for something the user did, or something that failed. */
export function Notice({ kind = 'info', children, onDismiss }) {
  if (!children) return null
  return (
    <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onDismiss ? (
        <button type="button" className="link" onClick={onDismiss} aria-label="Dismiss">
          ×
        </button>
      ) : null}
    </div>
  )
}

export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let live = true
    setState((s) => ({ ...s, loading: true, error: null }))
    Promise.resolve().then(() => live ? fn(controller.signal) : null)
      .then((data) => { if (live) setState({ loading: false, error: null, data }) })
      .catch((error) => {
        if (!live || error.name === 'AbortError') return
        setState({ loading: false, error, data: null })
      })
    return () => {
      live = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce])

  return [state, () => setNonce((n) => n + 1)]
}

/**
 * A labelled form control. The label is a real `<label>` bound to the input,
 * so clicking it focuses the field and a screen reader announces the pair.
 */
export function Input({ label, hint, error, as = 'input', children, ...rest }) {
  const id = useId()
  const Tag = as
  return (
    <div className={`field ${error ? 'field-bad' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <Tag id={id} {...rest}>{children}</Tag>
      {hint && !error && <small className="muted">{hint}</small>}
      {error && <small className="bad">{error}</small>}
    </div>
  )
}

/** A select backed by the code sets, so screens never hard-code a code list. */
export function CodeSelect({ label, domain, value, onChange, allowEmpty = true,
                            ...rest }) {
  const codes = useCodes(domain)
  const [find,setFind] = useState('')
  return <>
    {domain==='lease_type' && <Input label="Find lease type" type="search" value={find} placeholder="Code, English or Arabic"
      onChange={e=>setFind(e.target.value)}/>}
    <Input label={label} as="select" value={value ?? ''} onChange={onChange}
           {...rest}>
      {allowEmpty && <option value="">—</option>}
      {codes.filter(c=>!find || c.code===value || [c.code,c.name_en,c.name_ar].join(' ').toLowerCase().includes(find.toLowerCase())).map((c) => (
        <option key={c.code} value={c.code}>
          {domain==='lease_type' ? [c.code,c.name_en,c.name_ar].filter(Boolean).join(' · ') : c.name_en || c.code}
        </option>
      ))}
    </Input>
  </>
}

export function refreshCodes(domain) {
  codeCache.delete(domain)
  loadCodes(domain)
}

/**
 * The code sets, fetched once per domain and shared.
 *
 * ⚠ A component that fetches its own domain looks harmless until it is used
 * in a table cell: every row fires the same request, and each one is aborted
 * when its row re-renders, so the name never arrives and the column shows
 * raw codes forever. Two dependents produced 44 requests and no names.
 *
 * So the cache lives here, outside React: one request per domain for the
 * whole page, and a resolved domain renders straight away.
 */
const codeCache = new Map()   // domain -> array of codes
const codeLoading = new Map() // domain -> in-flight promise
const codeWaiters = new Set() // components to re-render when a domain lands

function loadCodes(domain) {
  if (codeCache.has(domain)) return codeCache.get(domain)
  if (!codeLoading.has(domain)) {
    codeLoading.set(domain, api.get(`/api/v1/codes/${domain}`)
      .then((codes) => {
        codeCache.set(domain, codes || [])
        codeLoading.delete(domain)
        codeWaiters.forEach((notify) => notify())
        return codes
      })
      .catch(() => {
        // A domain that cannot be read leaves the raw code on screen, which
        // is the honest outcome: better a visible code than a blank cell.
        codeCache.set(domain, [])
        codeLoading.delete(domain)
        codeWaiters.forEach((notify) => notify())
        return []
      }))
  }
  return null
}

export function useCodes(domain) {
  const [, bump] = useState(0)
  useEffect(() => {
    const notify = () => bump((n) => n + 1)
    codeWaiters.add(notify)
    loadCodes(domain)
    return () => { codeWaiters.delete(notify) }
  }, [domain])
  return codeCache.get(domain) || []
}

/**
 * The name behind a code, for a table cell.
 *
 * A code is how the database stores the thing; it is not what anybody wants
 * to read. Printing `DAUGH` in a Relationship column reads as a defect even when the data is right.
 *
 * Falls back to the raw code when the domain has no such entry, which is
 * worth seeing rather than hiding — it means the stored value is wrong.
 */
export function CodeName({ domain, code, fallback = '—' }) {
  const codes = useCodes(domain)
  if (!code) return fallback
  const match = codes.find((c) => c.code === code)
  return match ? (match.name_en || match.code) : code
}

/**
 * A form section. Fields that belong together stay together.
 */
export function Fieldset({ legend, children, cols = 2 }) {
  return (
    <fieldset className="fieldset">
      <legend>{legend}</legend>
      <div className={`grid cols-${cols}`}>{children}</div>
    </fieldset>
  )
}

/** Saves a form, keeping the button honest about what is happening. */
export function useSave(fn) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)
  const pending = useRef(false)
  const save = useCallback(async (...args) => {
    if (pending.current) return
    pending.current = true
    setSaving(true); setError(null); setDone(false)
    try {
      const out = await fn(...args)
      setDone(true)
      return out
    } catch (err) {
      // The API's message is the useful one — it names the field and why.
      setError(err instanceof ApiError ? err.message : String(err))
      return undefined
    } finally {
      pending.current = false
      setSaving(false)
    }
  }, [fn])
  return { save, saving, error, done, clearError: () => setError(null) }
}

// Shared by the five registers. The URL retains the current page on Back.
export function useRegister(path, filters) {
  const [params, setParams] = useSearchParams()
  const offset = Math.max(0, Math.min(Number.parseInt(params.get('offset'), 10) || 0, 1e8))
  const qs = new URLSearchParams({ limit: '30', offset: String(offset) })
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value != null) qs.set(key, String(value))
  }
  const url = `${path}?${qs}`
  const [result, retry] = useAsync(signal => api.get(url, { signal }), [url])
  function go(next) {
    const copy = new URLSearchParams(params)
    if (next > 0) copy.set('offset', String(next))
    else copy.delete('offset')
    setParams(copy)
  }
  const page = result.data?.page
  const pager = page && !result.loading && (page.total > page.limit || offset > 0) ? (
    <nav className="pager" aria-label="Results">
      <span>{page.total > offset ? `${offset + 1}–${Math.min(offset + page.limit, page.total)} of ${page.total}` : 'End of results'}</span>
      <button type="button" className="btn" disabled={!offset} onClick={() => go(offset - page.limit)}>Previous</button>
      <button type="button" className="btn" disabled={offset + page.limit >= page.total}
              onClick={() => go(offset + page.limit)}>Next</button>
    </nav>
  ) : null
  return [{ ...result, data: result.data?.items }, retry, pager, () => go(0)]
}

export function UnitClassSelect(props) {
  const [state, retry] = useAsync(signal => api.get('/api/v1/rates/classes', { signal }))
  return <Resource state={state} onRetry={retry}>
    {classes => <Input as="select" label="Unit class" {...props}>
      <option value="">Choose a class</option>
      {classes.map(row => <option key={row.code} value={row.code}>{row.name} ({row.code})</option>)}
    </Input>}
  </Resource>
}

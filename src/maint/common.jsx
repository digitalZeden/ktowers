import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, day } from '../lib/api'
import { changedFields } from '../lib/session'
import { Input, Notice, Pill, Resource, useAsync, useRegister } from '../components/ui'
import { AR } from './arabic'
import './maint.css'

/* Language ---------------------------------------------------------------- */
const Language = createContext({ ar: false, tr: text => text })
export const useTr = () => useContext(Language).tr

export function MaintPage({ title, sub, actions, children }) {
  const [ar, setAr] = useState(() => sessionStorage.getItem('leasing.maint.lang') === 'ar')
  const language = useMemo(() => ({ ar, tr: text => (ar && AR[text]) || text }), [ar])
  const swap = () => {
    sessionStorage.setItem('leasing.maint.lang', ar ? 'en' : 'ar')
    setAr(!ar)
  }
  return <Language.Provider value={language}>
    <div className="page maint" lang={ar ? 'ar' : 'en'} dir={ar ? 'rtl' : 'ltr'}>
      <header className="page-head maint-head">
        <div><h1>{language.tr(title)}</h1>{sub && <p className="muted">{language.tr(sub)}</p>}</div>
        <div className="row gap no-print">{actions}
          <button type="button" className="ghost" onClick={swap}>{ar ? 'English' : 'العربية'}</button></div>
      </header>
      {children}
    </div>
  </Language.Provider>
}

export function T({ children }) { return useTr()(children) }

/* Status ------------------------------------------------------------------ */
const TONES = {
  draft: 'neutral', scheduled: 'warn', in_progress: 'warn', on_hold: 'bad', completed: 'good', closed: 'good',
  cancelled: 'neutral', rejected: 'bad', awaiting_initial: 'warn', awaiting_final: 'warn', approved: 'good',
  issued: 'good', awaiting_pm: 'warn', awaiting_fm: 'warn', awaiting_gm: 'warn', sent: 'warn',
  part_received: 'warn', received: 'good', quoted: 'warn', awarded: 'good', exported: 'good', paid: 'good',
}
export const LABELS = {
  draft: 'Draft', scheduled: 'Scheduled', in_progress: 'In progress', on_hold: 'On hold', completed: 'Completed',
  closed: 'Closed', cancelled: 'Cancelled', rejected: 'Rejected', awaiting_initial: 'Awaiting first approval',
  awaiting_final: 'Awaiting final approval', approved: 'Approved', issued: 'Issued', awaiting_pm: 'Awaiting property manager',
  awaiting_fm: 'Awaiting finance manager', awaiting_gm: 'Awaiting general manager', sent: 'Sent to supplier',
  part_received: 'Part received', received: 'Received', quoted: 'Quoted', awarded: 'Awarded', exported: 'Sent to ERP', paid: 'Paid',
  tenant_request: 'Tenant request', preventive: 'Preventive', pm_inspection: 'Inspection', renovation: 'Renovation',
  internal: 'Internal', project: 'Project', repair: 'Repair', other: 'Other', routine: 'Routine', emergency: 'Emergency',
  assigned: 'Assigned', done: 'Done', released: 'Released', competitive: 'Competitive', sole_source: 'Sole source', urgent: 'Urgent',
  property_manager: 'Property manager', finance_manager: 'Finance manager', general_manager: 'General manager',
  day: 'Day', week: 'Week', month: 'Month', year: 'Year',
}
export const named = code => LABELS[code] ?? code ?? '—'
export function Status({ code }) {
  const tr = useTr()
  return <Pill tone={TONES[code]}>{tr(named(code))}</Pill>
}
/** 1.1 less 0.4 is 0.7000000000000001 to a browser, and the server refuses it. */
export const less = (a, b) => Number((Number(a) - Number(b)).toFixed(3))
export const qty = value => {
  if (value == null) return '—'
  const text = Number(value).toLocaleString('en-US', { maximumFractionDigits: 3 })
  // Isolated, or an Arabic page moves the minus sign to the other end.
  return value < 0 ? '\u2066' + text + '\u2069' : text
}
const riyadh = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' })
// Isolated left to right, or an Arabic page moves the day to the wrong end.
export const when = value => value ? '\u2066' + riyadh.format(new Date(value)) + '\u2069' : '—'
/** Today in Riyadh, whatever clock the computer keeps. */
export const today = () => day(new Date().toISOString())

/* Data -------------------------------------------------------------------- */
let lookupPromise
/** After a warehouse or a plan is saved, the next screen asks for the lists again. */
export const refreshLookups = () => { lookupPromise = undefined }
export function useLookups() {
  const [data, setData] = useState(null)
  useEffect(() => {
    let live = true
    lookupPromise ??= api.get('/api/v1/maintenance/lookups')
    lookupPromise.then(d => live && setData(d)).catch(() => { lookupPromise = undefined })
    return () => { live = false }
  }, [])
  return data ?? { properties: [], workshops: [], warehouses: [], part_types: [], plans: [], hold_reasons: [] }
}

/** Form state: bind('name') for the control, body() for the request, changed() for
 *  an edit, which must not send back what someone else has changed since. */
export function useForm(initial) {
  const [form, setForm] = useState(initial)
  const [shown] = useState(initial)
  const bind = name => typeof initial[name] === 'boolean'
    ? { checked: form[name], onChange: e => setForm({ ...form, [name]: e.target.checked }) }
    : { value: form[name] ?? '', onChange: e => setForm({ ...form, [name]: e.target.value }) }
  const body = () => Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]))
  return { form, bind, body, changed: () => changedFields(shown, form), setForm, reset: () => setForm(initial) }
}

/** Send a change; show the server's own sentence if it refuses. With `once` the form
 *  has a key of its own: sent again after a lost connection, it is booked once. */
export function useSend(onDone, { once = false } = {}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sending = useRef(false)
  const key = useRef(null)
  async function send(method, path, body) {
    if (sending.current) return undefined
    sending.current = true
    setBusy(true); setError('')
    try {
      if (once) key.current ??= crypto.randomUUID()
      const result = await api[method]('/api/v1' + path, body, once ? { key: key.current } : undefined)
      key.current = null
      onDone?.(result)
      return result
    } catch (err) {
      setError(err.message)
      return undefined
    } finally { sending.current = false; setBusy(false) }
  }
  return { send, busy, error, notice: error ? <Notice kind="error" onDismiss={() => setError('')}>{error}</Notice> : null }
}

/** False for a moment after an approval, while the buttons of the next one appear in
 *  the same place: the second half of a slow double click must not press them. */
export function useSettled(justChanged) {
  const [settled, setSettled] = useState(!justChanged)
  useEffect(() => {
    if (settled) return undefined
    const timer = setTimeout(() => setSettled(true), 2000)
    return () => clearTimeout(timer)
  }, [settled])
  return settled
}

/** How old the list is that says who works here. */
export function StaffListAge() {
  const [state] = useAsync(signal => api.get('/api/v1/maintenance/staff-list', { signal }))
  const list = state.data
  if (!list) return null
  if (!list.accepted_at && !list.refused_at) return <p className="muted small"><T>No staff list is connected. Add and change technicians here.</T></p>
  return <>
    {list.accepted_at && <p className="muted small"><T>Staff list of</T> {when(list.as_of)} · <T>last checked</T> {when(list.accepted_at)}</p>}
    {list.refused && <Notice kind="error"><span><T>The latest staff list was refused and nothing was changed.</T> <bdi>{list.refusal}.</bdi>{' '}
      <T>If people have really left, select Edit on each one under Technicians and clear Working here.</T></span></Notice>}
    {list.late && <Notice kind="error"><T>The hourly check of the staff list has stopped. Tell the administrator.</T></Notice>}</>
}

/* Controls ---------------------------------------------------------------- */
export function Pick({ label, options, any, ...rest }) {
  const tr = useTr()
  return <Input label={tr(label)} as="select" {...rest}>
    {any !== undefined && <option value="">{tr(any)}</option>}
    {options.map(o => typeof o === 'string'
      ? <option key={o} value={o}>{tr(named(o))}</option>
      : <option key={o.code} value={o.code}>{o.name} ({o.code})</option>)}
  </Input>
}
export function Text({ label, hint, ...rest }) {
  const tr = useTr()
  return <Input label={tr(label)} hint={hint && tr(hint)} {...rest} />
}
export function Check({ label, ...rest }) {
  const tr = useTr()
  return <label className="check"><input type="checkbox" {...rest} /> {tr(label)}</label>
}

/** Type a number or a few letters; the matches appear as suggestions. */
export function Finder({ label, path, idKey, nameKey, value, onChange, ...rest }) {
  const tr = useTr()
  const list = useId()
  const [rows, setRows] = useState([])
  useEffect(() => {
    if (!value || value.length < 2) return undefined
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api.get(`${path}?limit=20&q=${encodeURIComponent(value)}`, { signal: controller.signal })
        .then(d => setRows(d.items ?? d)).catch(() => {})
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [path, value])
  return <div><Input label={tr(label)} list={list} value={value} autoComplete="off"
      onChange={e => onChange(e.target.value)} hint={rows.find(r => r[idKey] === value)?.[nameKey]} {...rest} />
    <datalist id={list}>{rows.map(r => <option key={r[idKey]} value={r[idKey]}>{r[nameKey]}</option>)}</datalist></div>
}
export const PartFinder = props => <Finder label="Part number" path="/api/v1/stores/parts" idKey="part_no" nameKey="description_en" {...props} />
export const SupplierFinder = props => <Finder label="Supplier number" path="/api/v1/purchasing/suppliers" idKey="supplier_no" nameKey="name_en" {...props} />

export function BinPick({ warehouse, label = 'Bin', ...rest }) {
  const [state] = useAsync(signal => warehouse
    ? api.get('/api/v1/maintenance/bins?warehouse=' + encodeURIComponent(warehouse), { signal }) : [], [warehouse])
  return <Pick label={label} any="Choose" options={state.data ?? []} {...rest} />
}

/* Layout ------------------------------------------------------------------ */
export function Section({ title, actions, children }) {
  const tr = useTr()
  return <section className="panel"><header className="panel-head"><h2>{tr(title)}</h2>{actions}</header>{children}</section>
}
export function Table({ columns, rows, none = 'Nothing here yet.', rowKey }) {
  const tr = useTr()
  if (!rows.length) return <p className="muted pad">{tr(none)}</p>
  return <div className="report-scroll"><table className="table compact">
    <thead><tr>{columns.map(([head,, kind], i) => <th key={i} className={kind}>{tr(head)}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={rowKey ? r[rowKey] : i}>
      {columns.map(([, cell, kind], j) => <td key={j} className={kind}>{(typeof cell === 'function' ? cell(r, i) : r[cell]) ?? '—'}</td>)}
    </tr>)}</tbody>
  </table></div>
}
export function Facts({ items }) {
  const tr = useTr()
  return <dl className="facts">{items.filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => <div key={k}><dt>{tr(k)}</dt><dd>{v}</dd></div>)}</dl>
}

/** A searchable, paged list. Filters apply on submit, so typing asks nothing,
 *  and live in the address, so Back returns to the same list. */
export function useList({ path, fields = {}, fixed = {}, columns, rowKey, search = 'Search' }) {
  const [params, setParams] = useSearchParams()
  const applied = Object.fromEntries(Object.entries({ q: '', ...fields }).map(([name, usual]) =>
    [name, !params.has(name) ? usual : typeof usual === 'boolean' ? params.get(name) === '1' : params.get(name)]))
  const here = JSON.stringify(applied)
  const [draft, setDraft] = useState(applied)
  useEffect(() => setDraft(JSON.parse(here)), [here])
  const [state, retry, pager] = useRegister('/api/v1' + path, { ...fixed, ...applied })
  function apply(e) {
    e.preventDefault()
    setParams(Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== '')
      .map(([k, v]) => [k, typeof v === 'boolean' ? (v ? '1' : '0') : v])))
  }
  const bind = name => typeof draft[name] === 'boolean'
    ? { checked: draft[name], onChange: e => setDraft({ ...draft, [name]: e.target.checked }) }
    : { value: draft[name], onChange: e => setDraft({ ...draft, [name]: e.target.value }) }
  return {
    retry,
    view: controls => <section className="panel">
      <form className="toolbar row gap no-print" onSubmit={apply}>
        <Text label={search} type="search" {...bind('q')} />{controls?.(bind)}
        <button type="submit"><T>Search</T></button>
      </form>
      <Resource state={state} onRetry={retry}>{rows => <Table columns={columns} rows={rows} rowKey={rowKey} none="Nothing matches." />}</Resource>
      {pager}
    </section>,
  }
}

/** Order, quotation and voucher lines: the same rows, different columns. */
export function Lines({ lines, setLines, blank, children }) {
  const change = (i, patch) => setLines(lines.map((line, j) => j === i ? { ...line, ...patch } : line))
  return <div className="lines">
    {lines.map((line, i) => <fieldset key={line.key} className="line-row"><legend>{i + 1}</legend>
      {children(line, patch => change(i, patch))}
      {lines.length > 1 && <button type="button" className="link" onClick={() => setLines(lines.filter((_, j) => j !== i))}><T>Remove</T></button>}
    </fieldset>)}
    <button type="button" className="ghost" onClick={() => setLines([...lines, { ...blank, key: Date.now() + Math.random() }])}><T>Add a line</T></button>
  </div>
}
export const newLines = blank => [{ ...blank, key: 1 }]
export const sendLines = lines => lines.map(line => Object.fromEntries(
  Object.entries(line).filter(([k]) => k !== 'key').map(([k, v]) => [k, v === '' ? null : v])))

export const WorkLink = ({ id, no }) => id ? <Link to={'/maintenance/work-orders/' + id}>{no}</Link> : '—'

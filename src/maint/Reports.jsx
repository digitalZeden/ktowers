import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { api, sar } from '../lib/api'
import { Input, Resource, useAsync } from '../components/ui'
import { downloadBlob } from '../components/Attachments'
import { MaintPage, Section, T, Table, Text, qty, useForm, useTr } from './common'

const title = key => key.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()).replace(/ sar$/, ', SAR').replace(' vat', ' VAT')
const MONEY = /value|price|vat$/
const CODES = new Set(['part_no', 'supplier_no', 'employee_no', 'warehouse_code', 'location_code', 'unit_no'])
const show = (key, value) => value == null ? '—' : CODES.has(key) || Number.isNaN(Number(value)) ? String(value) : MONEY.test(key) ? sar(value) : qty(value)
const numeric = (key, rows) => !CODES.has(key) && rows.some(r => r[key] != null) && rows.every(r => r[key] == null || !Number.isNaN(Number(r[key])))

function save(name, rows) {
  const cell = value => {
    const s = String(value ?? '')
    // A supplier called "=HYPERLINK(...)" must not run when the file is opened.
    const safe = /^\s*[=+@-]/.test(s) && Number.isNaN(Number(s)) ? "'" + s : s
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const keys = Object.keys(rows[0])
  downloadBlob(new Blob(['\ufeff' + [keys.map(title), ...rows.map(r => keys.map(k => r[k]))].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }), name + '.csv')
}

export function MaintReports() {
  const [names, retry] = useAsync(signal => api.get('/api/v1/maintenance/reports', { signal }))
  return <MaintPage title="Maintenance reports"><Resource state={names} onRetry={retry}>{list => <Report names={list} />}</Resource></MaintPage>
}
function Report({ names }) {
  const tr = useTr()
  const [params, setParams] = useSearchParams()
  const name = names.includes(params.get('name')) ? params.get('name') : names[0]
  const f = useForm({ from: '', until: '' })
  const [dates, setDates] = useState({ from: '', until: '' })
  const query = new URLSearchParams(Object.entries(dates).filter(([, v]) => v))
  const [state, retry] = useAsync(signal => api.get(`/api/v1/maintenance/reports/${encodeURIComponent(name)}?${query}`, { signal }), [name, query.toString()])
  const data = state.loading || state.error ? null : state.data
  return <><section className="panel no-print"><form className="toolbar row gap" onSubmit={e => { e.preventDefault(); setDates(f.form) }}>
      <Input label={tr('Report')} as="select" value={name} onChange={e => setParams({ name: e.target.value })}>{names.map(n => <option key={n} value={n}>{tr(n)}</option>)}</Input>
      {data?.dated && <><Text label="From" type="date" {...f.bind('from')} /><Text label="Until" type="date" {...f.bind('until')} /><button type="submit"><T>Show</T></button></>}
      {data?.rows.length > 0 && <><button type="button" className="ghost" onClick={() => save(name, data.rows)}><T>Export CSV</T> ({data.rows.length})</button><button type="button" className="ghost" onClick={() => window.print()}><T>Print</T></button></>}</form></section>
    <Section title={name} actions={data?.dated && <span className="muted small">{data.from} – {data.until}</span>}>
      <Resource state={state} onRetry={retry}>{d =>
        <ReportTable key={name + query.toString()} rows={d.rows} />}
      </Resource>
    </Section>
  </>
}

const PAGE_SIZE = 100

function ReportTable({ rows }) {
  const [start, setStart] = useState(0)
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  const end = Math.min(start + PAGE_SIZE, rows.length)
  const columns = Object.keys(rows[0] ?? {}).map(key =>
    [title(key), row => show(key, row[key]), numeric(key, rows) ? 'num' : ''])
  return <>
    {rows.length > PAGE_SIZE && <nav className="pager no-print">
      <button disabled={!start} onClick={() => setStart(start - PAGE_SIZE)}><T>Previous page</T></button>
      <span>{start + 1}–{end} / {rows.length}</span>
      <button disabled={end === rows.length} onClick={() => setStart(end)}><T>Next page</T></button>
    </nav>}
    <Table columns={columns} rows={printing ? rows : rows.slice(start, end)} none="Nothing to report for these dates." />
  </>
}

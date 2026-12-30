import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, day, sar } from '../lib/api'
import { Resource, useAsync } from '../components/ui'
import { needsAnother, useAuth } from '../lib/useAuth'
import {
  BinPick, Check, Facts, Lines, MaintPage, PartFinder, Pick, Section, Status, T, Table, Text, WorkLink, less, newLines, qty,
  sendLines, useForm, useList, useLookups, useSend, useSettled, when,
} from './common'

const partPath = no => '/maintenance/parts/' + encodeURIComponent(no)

export function Parts() {
  const { can } = useAuth()
  const go = useNavigate()
  const look = useLookups()
  const [adding, setAdding] = useState(false)
  const list = useList({ path: '/stores/parts', rowKey: 'part_no', search: 'Part number or description', fields: { part_type: '', in_stock: false, low_only: false, discontinued: false }, columns: [
    ['Part', r => <Link to={partPath(r.part_no)}>{r.part_no}</Link>], ['Description', 'description_en'], ['Type', 'part_type'],
    ['In stock', r => <span className={Number(r.reorder_point) > 0 && Number(r.qty_on_hand) <= Number(r.reorder_point) ? 'low' : ''}>{qty(r.qty_on_hand)}</span>, 'num'],
    ['Unit', 'uom'], ['Reorder at', r => qty(r.reorder_point), 'num'], ...(can('viewPurchasing') ? [['Average cost', r => sar(r.average_unit_cost), 'num']] : []), ['Last moved', r => day(r.date_last_txn)]] })
  return <MaintPage title="Parts and stock" actions={can('keepStores') && <button type="button" onClick={() => setAdding(!adding)}><T>{adding ? 'Cancel' : 'New part'}</T></button>}>
    {adding && <PartForm onDone={p => go(partPath(p.part_no))} />}
    {list.view(bind => <><Pick label="Type" any="Any" options={look.part_types} {...bind('part_type')} />
      <Check label="In stock only" {...bind('in_stock')} /><Check label="To reorder" {...bind('low_only')} /><Check label="Discontinued" {...bind('discontinued')} /></>)}</MaintPage>
}
function PartForm({ part, onDone }) {
  const look = useLookups()
  const start = { part_no: '', description_en: '', uom: 'EA', part_type_code: '', reorder_point: '', reorder_qty: '', safety_stock: '', max_qty: '' }
  if (part) { delete start.part_no; for (const k of Object.keys(start)) start[k] = part[k] ?? ''; start.is_discontinued = part.is_discontinued }
  const f = useForm(start)
  const { send, busy, notice } = useSend(onDone)
  return <form className="form panel" onSubmit={e => { e.preventDefault()
      part ? send('patch', '/stores/parts/' + encodeURIComponent(part.part_no), f.body()) : send('post', '/stores/parts', f.body()) }}>
    {notice}<div className="grid cols-3">{!part && <Text label="Part number" required {...f.bind('part_no')} />}
      <Text label="Description" required {...f.bind('description_en')} /><Text label="Unit" required {...f.bind('uom')} />
      <Pick label="Type" any="None" options={look.part_types} {...f.bind('part_type_code')} />
      {[['Reorder at', 'reorder_point'], ['Order quantity', 'reorder_qty'], ['Safety stock', 'safety_stock'], ['Most to hold', 'max_qty']].map(([label, k]) =>
        <Text key={k} label={label} type="number" min="0" step="0.001" {...f.bind(k)} />)}
      {part && <Check label="Discontinued" {...f.bind('is_discontinued')} />}</div>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button></div></form>
}
export function Part() {
  const no = useParams()['*']
  const { can } = useAuth()
  const [mode, setMode] = useState('')
  const [state, retry] = useAsync(signal => api.get('/api/v1/stores/parts/' + encodeURIComponent(no), { signal }), [no])
  const done = () => { setMode(''); retry() }
  return <MaintPage title="Part" actions={can('keepStores') && [['edit', 'Edit'], ['count', 'Record a count'], ['move', 'Move to another bin']].map(([k, label]) =>
      <button key={k} type="button" className={mode === k ? '' : 'ghost'} onClick={() => setMode(mode === k ? '' : k)}><T>{label}</T></button>)}>
    <Resource state={state} onRetry={retry}>{p => <>
      {mode === 'edit' && <PartForm part={p} onDone={done} />}{mode === 'count' && <Count part={p} onDone={done} />}{mode === 'move' && <Move part={p} onDone={done} />}
      <Section title={`${p.part_no} · ${p.description_en}`}><Facts items={[['In stock', qty(p.qty_on_hand ?? 0) + ' ' + p.uom], ...(can('viewPurchasing') ? [['Average cost', sar(p.average_unit_cost ?? 0)],
          ['Stock value, SAR', sar((p.qty_on_hand ?? 0) * (p.average_unit_cost ?? 0))]] : []), ['Last purchase price', p.last_po_unit_price && sar(p.last_po_unit_price)], ['Type', p.part_type],
        ['Reorder at', p.reorder_point && qty(p.reorder_point)], ['Order quantity', p.reorder_qty && qty(p.reorder_qty)], ['Last counted', p.date_last_count]]} /></Section>
      <Section title="Where it is"><Table rows={p.locations} none="None in stock." columns={[['Warehouse', r => `${r.warehouse_code} · ${r.warehouse}`], ['Bin', 'location_code'],
        ['Quantity', r => <span className={r.qty_at_location < 0 ? 'low' : ''}>{qty(r.qty_at_location)}</span>, 'num'], ['Last moved', r => day(r.date_last_txn)]]} /></Section>
      <Section title="Latest 100 movements"><Table rows={p.movements} rowKey="txn_id" columns={[['Date', r => day(r.txn_date)], ['Movement', 'movement'], ['Bin', r => `${r.warehouse_code}/${r.location_code}`],
        ['Quantity', r => qty(r.qty_change), 'num'], ...(can('viewPurchasing') ? [['Price', r => sar(r.unit_price), 'num']] : []), ['Work order', r => <WorkLink id={r.work_order_id} no={r.work_order_no} />], ['By', 'created_by'], ['Remarks', 'remarks']]} /></Section>
    </>}</Resource></MaintPage>
}
function Count({ part, onDone }) {
  const look = useLookups()
  const first = part.locations[0] ?? {}
  const f = useForm({ warehouse_code: first.warehouse_code ?? '', location_code: first.location_code ?? '', counted_qty: '', reason: '' })
  const { send, busy, notice } = useSend(onDone)
  return <form className="panel" onSubmit={e => { e.preventDefault(); send('post', '/stores/count', { ...f.body(), part_no: part.part_no }) }}>{notice}<div className="act">
    <Pick label="Warehouse" any="Choose" required options={look.warehouses} {...f.bind('warehouse_code')} /><BinPick warehouse={f.form.warehouse_code} required {...f.bind('location_code')} />
    <Text label="Counted on the shelf" type="number" min="0" step="0.001" required {...f.bind('counted_qty')} />
    <div className="wide"><Text label="Reason" required minLength={3} {...f.bind('reason')} /></div><button type="submit" disabled={busy}><T>Save count</T></button></div></form>
}
function Move({ part, onDone }) {
  const look = useLookups()
  const first = part.locations[0] ?? {}
  const f = useForm({ from_warehouse: first.warehouse_code ?? '', from_location: first.location_code ?? '', to_warehouse: '', to_location: '', qty: '', remarks: '' })
  const { send, busy, notice } = useSend(onDone, { once: true })
  return <form className="panel" onSubmit={e => { e.preventDefault(); send('post', '/stores/transfer', { ...f.body(), part_no: part.part_no }) }}>{notice}<div className="act">
    <Pick label="From warehouse" any="Choose" required options={look.warehouses} {...f.bind('from_warehouse')} /><BinPick label="From bin" warehouse={f.form.from_warehouse} required {...f.bind('from_location')} />
    <Pick label="To warehouse" any="Choose" required options={look.warehouses} {...f.bind('to_warehouse')} /><BinPick label="To bin" warehouse={f.form.to_warehouse} required {...f.bind('to_location')} />
    <Text label="Quantity" type="number" min="0.001" step="0.001" required {...f.bind('qty')} /><button type="submit" disabled={busy}><T>Move</T></button></div></form>
}

/* Material vouchers ------------------------------------------------------- */
export function Vouchers() {
  const { can } = useAuth()
  const [params] = useSearchParams()
  const work = params.get('new')
  const [adding, setAdding] = useState(Boolean(work))
  const list = useList({ path: '/stores/vouchers', rowKey: 'issue_voucher_id', search: 'Voucher or work order', fields: { status: '', open_only: false }, columns: [
    ['Voucher', r => <Link to={'/maintenance/vouchers/' + r.issue_voucher_id}>{r.voucher_no}</Link>], ['Work order', r => <WorkLink id={r.work_order_id} no={r.work_order_no} />],
    ['Warehouse', 'warehouse_code'], ['Lines', 'lines', 'num'], ['Requested', r => when(r.requested_at)], ['By', 'requested_by'], ['Status', r => <Status code={r.status_code} />]] })
  return <MaintPage title="Material vouchers" sub="Asked for, approved twice, then issued" actions={can('askMaterial') &&
      <button type="button" onClick={() => setAdding(!adding)}><T>{adding ? 'Cancel' : 'Request material'}</T></button>}>
    {adding && <NewVoucher work={work} />}{list.view(bind => <><Pick label="Status" any="Any" options={['awaiting_initial', 'awaiting_final', 'approved', 'issued', 'rejected', 'cancelled']} {...bind('status')} />
      <Check label="Open only" {...bind('open_only')} /></>)}</MaintPage>
}
const LINE = { part_no: '', required_qty: '' }
function NewVoucher({ work }) {
  const go = useNavigate()
  const look = useLookups()
  const f = useForm({ warehouse_code: '', remarks: '' })
  const [lines, setLines] = useState(() => newLines(LINE))
  const { send, busy, notice } = useSend(v => go('/maintenance/vouchers/' + v.issue_voucher_id))
  return <form className="form panel" onSubmit={e => { e.preventDefault()
      send('post', '/stores/vouchers', { ...f.body(), work_order_id: work ? Number(work) : null, lines: sendLines(lines) }) }}>
    {notice}<p className="muted">{work ? <T>For the work order you came from.</T> : <T>Not for a work order. Say what it is for.</T>}</p>
    <div className="grid cols-2"><Pick label="Warehouse" any="Choose" required options={look.warehouses} {...f.bind('warehouse_code')} />
      <Text label="What it is for" required={!work} {...f.bind('remarks')} /></div>
    <Lines lines={lines} setLines={setLines} blank={LINE}>{(line, set) => <><PartFinder required value={line.part_no} onChange={part_no => set({ part_no })} />
      <Text label="Quantity" type="number" min="0.001" step="0.001" required value={line.required_qty} onChange={e => set({ required_qty: e.target.value })} /></>}</Lines>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Send for approval</T></button></div></form>
}
export function Voucher() {
  const { id } = useParams()
  const { can, user } = useAuth()
  const [changed, setChanged] = useState(null)
  const [state, retry] = useAsync(signal => api.get('/api/v1/stores/vouchers/' + id, { signal }), [id])
  const fresh = changed?.issue_voucher_id === Number(id) ? changed : state.data
  return <MaintPage title="Material voucher"><Resource state={{ ...state, data: fresh }} onRetry={retry}>{v => {
    const waiting = v.status_code === 'awaiting_initial' ? can('runWork') : v.status_code === 'awaiting_final' && ['maint_manager', 'admin'].includes(user.role)
    const decide = waiting && !(needsAnother(user) && [v.requested_by, v.initial_approved_by].includes(user.username))
    const cancel = ['awaiting_initial', 'awaiting_final', 'approved'].includes(v.status_code) && (can('runWork') || v.requested_by === user.username)
    return <><Section title={v.voucher_no} actions={<Status code={v.status_code} />}><Facts items={[['Work order', v.work_order_id && <WorkLink id={v.work_order_id} no={v.work_order_no} />], ['Warehouse', v.warehouse],
        ['Asked for by', v.requested_by], ['Requested', when(v.requested_at)], ['First approval', v.initial_approved_by], ['Final approval', v.final_approved_by],
        ['Issued by', v.issued_by], ['Received by', v.received_by], ['Rejected by', v.rejected_by], ['Reason', v.rejection_remarks], ['Remarks', v.remarks]]} /></Section>
      <Section title="Lines"><Table rows={v.lines} rowKey="line_id" columns={[['Part', r => <Link to={partPath(r.part_no)}>{r.part_no}</Link>], ['Description', 'description_en'], ['Asked', r => qty(r.required_qty), 'num'],
        ['Available', r => qty(r.qty_available), 'num'], ['Issued', r => qty(r.delivered_qty), 'num'], ['Returned', r => qty(r.returned_qty), 'num'], ['Unit', 'uom']]} /></Section>
      {(decide || cancel) && <Decide key={v.status_code} v={v} justChanged={Boolean(changed)} decide={decide} cancel={cancel} onDone={setChanged} />}
      {can('keepStores') && v.status_code === 'approved' && !(needsAnother(user) && [v.initial_approved_by, v.final_approved_by].includes(user.username)) && <Handover v={v} onDone={setChanged} />}
      {can('keepStores') && v.status_code === 'issued' && v.lines.some(l => Number(l.delivered_qty) > Number(l.returned_qty)) && <Handover back key={'back' + v.lines.reduce((n, l) => n + Number(l.returned_qty), 0)} v={v} onDone={setChanged} />}</>
  }}</Resource></MaintPage>
}
function Decide({ v, justChanged, decide, cancel, onDone }) {
  const f = useForm({ remarks: '' })
  const { send, busy: sending, notice } = useSend(onDone)
  const settled = useSettled(justChanged)
  const busy = sending || !settled
  const go = action => send('post', `/stores/vouchers/${v.issue_voucher_id}/decision`, { ...f.body(), action, seen: v.status_code })
  return <section className="panel">{notice}<div className="act"><div className="wide"><Text label="Note" {...f.bind('remarks')} /></div>
    {decide && <><button type="button" disabled={busy} onClick={() => go('approve')}><T>Approve</T></button><button type="button" className="ghost" disabled={busy} onClick={() => go('reject')}><T>Reject</T></button></>}
    {cancel && <button type="button" className="ghost" disabled={busy} onClick={() => go('cancel')}><T>Cancel voucher</T></button>}</div></section>
}
function Handover({ v, back, onDone }) {
  const [who, setWho] = useState('')
  const [lines, setLines] = useState(() => Object.fromEntries(v.lines.map(l => [l.line_id, { qty: back ? '' : Number(l.required_qty), location_code: l.suggested_location ?? '' }])))
  const { send, busy, notice } = useSend(onDone, { once: true })
  const set = (id, patch) => setLines({ ...lines, [id]: { ...lines[id], ...patch } })
  function submit(e) {
    e.preventDefault()
    const rows = v.lines.map(l => ({ line_id: l.line_id, ...lines[l.line_id] })).filter(l => Number(l.qty) > 0)
    send('post', `/stores/vouchers/${v.issue_voucher_id}/${back ? 'return' : 'issue'}`, back ? { returned_by: who, lines: rows }
      : { received_by: who, lines: rows.map(({ qty: delivered_qty, ...l }) => ({ ...l, delivered_qty })) })
  }
  return <Section title={back ? 'Material coming back' : 'Issue the material'}><form onSubmit={submit}>{notice}<div className="lines pad">
    {v.lines.map(l => <fieldset className="line-row" key={l.line_id}><legend>{l.part_no} · {l.description_en}</legend>
      <Text label="Quantity" type="number" min="0" step="0.001" max={back ? less(l.delivered_qty, l.returned_qty) : l.required_qty} value={lines[l.line_id].qty} onChange={e => set(l.line_id, { qty: e.target.value })} />
      <BinPick warehouse={v.warehouse_code} required={Number(lines[l.line_id].qty) > 0} value={lines[l.line_id].location_code} onChange={e => set(l.line_id, { location_code: e.target.value })} /></fieldset>)}</div>
    <div className="act"><Text label={back ? 'Returned by' : 'Received by'} required minLength={2} value={who} onChange={e => setWho(e.target.value)} />
      <button type="submit" disabled={busy}><T>{back ? 'Take back into stock' : 'Issue'}</T></button></div></form></Section>
}

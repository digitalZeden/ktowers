import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, day, sar } from '../lib/api'
import { Resource, useAsync } from '../components/ui'
import { useAuth } from '../lib/useAuth'
import {
  Check, Facts, Finder, MaintPage, Pick, Section, StaffListAge, Status, T, Table, Text, named, qty, today,
  useForm, useList, useLookups, useSend, useTr, when,
} from './common'

const TYPES = ['tenant_request', 'repair', 'internal', 'renovation', 'project', 'preventive', 'pm_inspection', 'other']
const OPEN = ['draft', 'scheduled', 'in_progress', 'on_hold']

/* Overview ---------------------------------------------------------------- */
export function MaintHome() {
  const { can } = useAuth()
  const [state, retry] = useAsync(signal => api.get('/api/v1/maintenance/summary', { signal }))
  return <MaintPage title="Maintenance" sub="Work orders, stores and purchasing"
    actions={can('raiseWork') ? <Link className="btn" to="/maintenance/work-orders?new=1"><T>New work order</T></Link>
      : <Link className="btn" to="/maintenance/guide"><T>How to create a work order</T></Link>}>
    <Resource state={state} onRetry={retry}>{d => <>
      <section className="tiles">
        <Tile label="Open work orders" value={d.counts.open_work} note={d.counts.raised_this_week} says="raised in 7 days" to="/maintenance/work-orders?open_only=1" />
        <Tile label="Emergencies open" value={d.counts.emergencies} warn />
        <Tile label="On hold" value={d.counts.on_hold} to="/maintenance/work-orders?status=on_hold" />
        <Tile label="Completed, waiting to close" value={d.counts.waiting_to_close} to="/maintenance/work-orders?status=completed" />
      </section>
      <section className="tiles">
        <Tile label="Preventive visits due in 7 days" value={d.counts.pm_due_soon} to="/maintenance/schedules" />
        <Tile label="Parts to reorder" value={d.counts.parts_to_reorder} warn />
        <Tile label="Vouchers waiting for approval" value={d.counts.vouchers_waiting} note={d.counts.vouchers_to_issue} says="ready to issue" />
        <Tile label="Orders waiting for approval" value={d.counts.orders_waiting} />
      </section>
      <div className="two-col">
        <Section title="Open work by workshop"><Load rows={d.by_workshop} /></Section>
        <Section title="Newest work orders"><Table rowKey="work_order_id" rows={d.newest} columns={[
          ['Number', r => <Link to={'/maintenance/work-orders/' + r.work_order_id}>{r.work_order_no}</Link>],
          ['Unit', 'unit_no'], ['Work requested', 'work_requested'], ['Status', r => <Status code={r.status_code} />]]} /></Section>
      </div>
    </>}</Resource>
  </MaintPage>
}
function Tile({ label, value, note, says, to, warn }) {
  const body = <><span className="tile-label"><T>{label}</T></span>
    <strong className={'tile-value ' + (warn && value > 0 ? 'warn' : '')}>{qty(value)}</strong>
    <span className="tile-sub muted">{says ? <>{qty(note)} <T>{says}</T></> : ' '}</span></>
  return to ? <Link className="tile" to={to}>{body}</Link> : <div className="tile">{body}</div>
}
function Load({ rows }) {
  const most = Math.max(1, ...rows.map(r => r.open_work))
  if (!rows.length) return <p className="muted pad"><T>No open work.</T></p>
  return <div style={{ paddingBlock: 10 }}>{rows.map(r => <div className="load-row" key={r.workshop}>
    <span>{r.workshop}</span><span><i style={{ width: 100 * r.open_work / most + '%' }} /></span><b className="num">{qty(r.open_work)}</b></div>)}</div>
}

/* Register and new request ------------------------------------------------ */
export function WorkOrders() {
  const { can } = useAuth()
  const [params] = useSearchParams()
  const look = useLookups()
  const [adding, setAdding] = useState(params.has('new') && can('raiseWork'))
  return <MaintPage title="Work orders" sub="Everything asked for, and what became of it"
    actions={can('raiseWork') && <button type="button" onClick={() => setAdding(!adding)}><T>{adding ? 'Cancel' : 'New work order'}</T></button>}>
    {adding && <NewWork look={look} />}
    <WorkList look={look} />
  </MaintPage>
}
function WorkList({ look }) {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const list = useList({
    path: '/maintenance/work-orders', rowKey: 'work_order_id', search: 'Number, unit or words',
    fields: { status: '', workshop: '', wo_type: '', from: '', until: '', open_only: false,
      // The overview's tiles count everyone's work, so the list they open does too.
      mine: user.role === 'maint_technician' && !params.has('status') && !params.has('open_only') },
    columns: [
      ['Number', r => <Link to={'/maintenance/work-orders/' + r.work_order_id}>{r.work_order_no}</Link>],
      ['Requested', r => day(r.request_date)], ['Unit', r => r.unit_no ?? r.location_text],
      ['Work requested', 'work_requested', 'wrap'], ['Workshop', 'workshop'], ['Type', r => <T>{named(r.wo_type)}</T>],
      ['Priority', r => r.priority === 'emergency' ? <span className="low"><T>Emergency</T></span> : <T>Routine</T>],
      ['Status', r => <Status code={r.status_code} />]],
  })
  return list.view(bind => <>
    <Pick label="Status" any="Any" options={[...OPEN, 'completed', 'closed', 'cancelled']} {...bind('status')} />
    <Pick label="Workshop" any="Any" options={look.workshops} {...bind('workshop')} />
    <Pick label="Type" any="Any" options={TYPES} {...bind('wo_type')} />
    <Text label="From" type="date" {...bind('from')} /><Text label="Until" type="date" {...bind('until')} />
    <Check label="Open only" {...bind('open_only')} /><Check label="Mine" {...bind('mine')} /></>)
}
const BLANK = { wo_type: 'tenant_request', priority: 'routine', work_requested: '', unit_no: '', property_id: '', location_text: '',
  workshop_code: '', activity_code: '', requestor_name: '', requestor_contact: '', requestor_available: '' }
function NewWork({ look }) {
  const go = useNavigate()
  return <WorkForm look={look} onDone={made => go('/maintenance/work-orders/' + made.work_order_id)} />
}
function WorkForm({ look, wo, onDone }) {
  const start = wo ? Object.fromEntries(Object.keys(BLANK).filter(k => !['wo_type', 'requestor_available'].includes(k)).map(k => [k, wo[k] ?? ''])) : BLANK
  const f = useForm(start)
  const { send, busy, notice } = useSend(onDone)
  function submit(e) {
    e.preventDefault()
    // An edit sends only what was changed, so nothing else can be lost.
    const body = Object.fromEntries(Object.entries(f.body()).filter(([k]) => !wo || f.form[k] !== start[k]))
    if (!wo) return send('post', '/maintenance/work-orders', body)
    if (body.unit_no) delete body.property_id
    return Object.keys(body).length ? send('patch', '/maintenance/work-orders/' + wo.work_order_id, body) : onDone(wo)
  }
  return <form className="form panel" onSubmit={submit}>
    {notice}
    <div className="grid cols-3">
      {!wo && <Pick label="Type" options={TYPES} {...f.bind('wo_type')} />}
      <Pick label="Priority" options={['routine', 'emergency']} {...f.bind('priority')} />
      <Pick label="Workshop" any="Not decided" options={look.workshops} {...f.bind('workshop_code')} />
      <Text label="Unit number" hint="Blank for a common area" {...f.bind('unit_no')} />
      <Pick label="Property" any="From the unit" options={look.properties} {...f.bind('property_id')} />
      <Text label="Location" {...f.bind('location_text')} />
      <Finder label="Activity code" path="/api/v1/maintenance/activities" idKey="code" nameKey="name" value={f.form.activity_code}
        onChange={activity_code => f.setForm({ ...f.form, activity_code })} />
      <Text label="Asked for by" {...f.bind('requestor_name')} /><Text label="Phone" {...f.bind('requestor_contact')} />
      {!wo && <Text label="When someone is home" {...f.bind('requestor_available')} />}
    </div>
    <Text label="Work requested" as="textarea" rows={3} required minLength={3} {...f.bind('work_requested')} />
    <div className="form-actions"><button type="submit" disabled={busy}><T>{wo ? 'Save' : 'Raise work order'}</T></button></div>
  </form>
}

/* One work order ---------------------------------------------------------- */
const VERBS = { schedule: 'Schedule', start: 'Start', hold: 'Put on hold', resume: 'Resume', complete: 'Complete',
  reopen: 'Reopen', close: 'Close', cancel: 'Cancel work order' }
const EVENTS = { ...VERBS, created: 'Raised', edited: 'Edited', assigned: 'Technician assigned', released: 'Technician released', hours: 'Hours booked' }

export function WorkOrder() {
  const { id } = useParams()
  const { can, user } = useAuth()
  const look = useLookups()
  const [changed, setChanged] = useState(null)
  const [editing, setEditing] = useState(null)
  const [state, retry] = useAsync(signal => api.get('/api/v1/maintenance/work-orders/' + id, { signal }), [id])
  const fresh = changed?.work_order_id === Number(id) ? changed : state.data
  return <MaintPage title="Work order"><Resource state={{ ...state, data: fresh }} onRetry={retry}>{w => {
    const open = OPEN.includes(w.status_code)
    const onJob = w.jobs.some(j => j.username === user.username &&
      (['assigned', 'in_progress'].includes(j.status_code) || (w.status_code === 'completed' && j.status_code === 'done')))
    const mayEdit = can('runWork') && !['closed', 'cancelled'].includes(w.status_code)
    const allowed = w.actions.filter(a => can('runWork') || (onJob && ['start', 'hold', 'resume', 'complete'].includes(a)))
    if (mayEdit && editing === w.work_order_id) return <>
      <div className="row gap"><button type="button" className="ghost" onClick={() => setEditing(null)}><T>Cancel</T></button></div>
      <WorkForm look={look} wo={w} onDone={d => { setChanged(d); setEditing(null) }} /></>
    return <>
      <Section title={w.work_order_no} actions={<><Status code={w.status_code} />
          {mayEdit && <button type="button" className="ghost" onClick={() => setEditing(w.work_order_id)}><T>Edit</T></button>}</>}>
        <Facts items={[['Type', <T key="t">{named(w.wo_type)}</T>], ['Priority', <T key="p">{named(w.priority)}</T>],
          ['Unit', can('viewLeasing') && w.unit_id ? <Link to={'/units/' + w.unit_id}>{w.unit_no}</Link> : w.unit_no ?? w.legacy_unit_no], ['Location', w.location_text ?? w.location_code],
          ['Workshop', w.workshop], ['Activity', w.activity],
          ['Asset', w.asset_id && <Link to={'/maintenance/assets/' + w.asset_id}>{w.asset_code} {w.asset}</Link>],
          ['Requested', day(w.request_date)], ['Scheduled', w.scheduled_date && day(w.scheduled_date)], ['Completed', w.completed_at && when(w.completed_at)],
          ['Asked for by', w.requestor_name], ['Phone', w.requestor_contact], ['When someone is home', w.requestor_available],
          ['On hold because', look.hold_reasons.find(r => r.code === w.hold_reason_code)?.name], ['Hold note', w.hold_remarks], ['Raised by', w.created_by]]} />
        <p className="prose">{w.work_requested ?? '—'}</p>
        {w.work_done && <><h3 className="pad"><T>Work done</T></h3><p className="prose">{w.work_done}</p></>}
      </Section>
      {allowed.length > 0 && <Act key={w.status_code + w.scheduled_date} w={w} allowed={allowed} look={look} onDone={setChanged} />}
      <Section title="Technicians"><Table rows={w.jobs} rowKey="job_id" none="Nobody is assigned." columns={[
          ['Technician', r => [r.employee_no, r.full_name_en].filter(Boolean).join(' · ')], ['Instructions', 'work_desc'], ['Status', r => <Status code={r.status_code} />],
          ['', r => can('runWork') && open && ['assigned', 'in_progress'].includes(r.status_code) &&
            <Release w={w} employee={r.employee_no} onDone={setChanged} />]]} />
        {can('runWork') && open && <Assign w={w} onDone={setChanged} />}</Section>
      <Section title="Hours"><Table rows={w.labour} none="No hours booked." columns={[['Date', r => day(r.work_date)],
          ['Technician', r => [r.employee_no, r.full_name_en].filter(Boolean).join(' · ')], ['Normal', r => qty(r.normal_hours), 'num'],
          ['Overtime', r => qty(r.ot_hours), 'num'], ['Remarks', 'remarks']]} />
        {(can('runWork') || onJob) && ['in_progress', 'on_hold', 'completed'].includes(w.status_code) && <Hours w={w} own={!can('runWork')} onDone={setChanged} />}</Section>
      <Section title="Material" actions={can('askMaterial') && open && (user.role !== 'maint_technician' || onJob) &&
          <Link className="btn" to={'/maintenance/vouchers?new=' + w.work_order_id}><T>Request material</T></Link>}>
        <Table rows={w.parts} none="No material issued." columns={[['Part', r => can('viewStores') ? <Link to={'/maintenance/parts/' + encodeURIComponent(r.part_no)}>{r.part_no}</Link> : r.part_no],
          ['Description', 'description_en'], ['Asked', r => qty(r.requested_qty), 'num'], ['Issued', r => qty(r.issued_qty), 'num'], ['Unit', 'uom']]} />
        {w.vouchers.length > 0 && <Table rows={w.vouchers} rowKey="issue_voucher_id" columns={[
          ['Voucher', r => can('viewStores') ? <Link to={'/maintenance/vouchers/' + r.issue_voucher_id}>{r.voucher_no}</Link> : r.voucher_no],
          ['Requested', r => when(r.requested_at)], ['Status', r => <Status code={r.status_code} />]]} />}</Section>
      {can('viewPurchasing') && <Section title="Cost, SAR"><Facts items={[['Labour', sar(w.cost.labour)], ['Material', sar(w.cost.parts)], ['Outside cost', sar(w.cost.external)],
          ['Total', <b key="t">{sar(w.cost.total)}</b>], ['Hours booked', qty(w.cost.hours)]]} />
        {w.cost.unpriced_technicians > 0 && <p className="muted small pad">{w.cost.unpriced_technicians} <T>technician(s) have no hourly rate, so their hours are not in the labour figure.</T></p>}</Section>}
      <Section title="History"><Table rows={w.events} none="Imported from the previous maintenance system, which kept no history." columns={[['When', r => when(r.occurred_at)],
          ['Who', 'actor'], ['What', r => <T>{EVENTS[r.event_type] ?? r.event_type}</T>], ['Now', r => r.to_status && <Status code={r.to_status} />], ['Detail', 'detail']]} /></Section>
    </>
  }}</Resource></MaintPage>
}
function Act({ w, allowed, look, onDone }) {
  const f = useForm({ action: '', reason_code: '', remarks: '', work_done: '', scheduled_date: '', external_cost: '' })
  const { send, busy, notice } = useSend(onDone)
  const a = f.form.action
  const moving = w.status_code === 'scheduled'
  const tr = useTr()
  return <form className="panel" onSubmit={e => { e.preventDefault(); send('post', `/maintenance/work-orders/${w.work_order_id}/action`, f.body()) }}>
    {notice}<div className="act">
      <Text label="Next step" as="select" required {...f.bind('action')}><option value="">{tr('Choose')}</option>
        {allowed.map(x => <option key={x} value={x}>{tr(x === 'schedule' && moving ? 'Change the date' : VERBS[x])}</option>)}</Text>
      {a === 'schedule' && <Text label="Date" type="date" required {...f.bind('scheduled_date')} />}
      {a === 'hold' && <Pick label="Reason" any="Choose" options={look.hold_reasons} required {...f.bind('reason_code')} />}
      {a === 'complete' && <><div className="wide"><Text label="What was done" as="textarea" rows={2} required {...f.bind('work_done')} /></div>
        <Text label="Outside cost, SAR" type="number" min="0" step="0.01" {...f.bind('external_cost')} /></>}
      {(['hold', 'reopen', 'cancel', 'close'].includes(a) || (a === 'schedule' && moving)) && <div className="wide"><Text label="Note" required={['reopen', 'cancel', 'schedule'].includes(a)} {...f.bind('remarks')} /></div>}
      <button type="submit" disabled={busy || !a}><T>Save</T></button></div></form>
}
function Assign({ w, onDone }) {
  const [state] = useAsync(signal => api.get('/api/v1/maintenance/technicians', { signal }))
  const f = useForm({ employee_no: '', work_desc: '' })
  const { send, busy, notice } = useSend(d => { f.reset(); onDone(d) })
  const tr = useTr()
  return <form className="act" onSubmit={e => { e.preventDefault(); send('post', `/maintenance/work-orders/${w.work_order_id}/technicians`, f.body()) }}>
    {notice}<Text label="Technician" as="select" required {...f.bind('employee_no')}><option value="">{tr('Choose')}</option>
      {(state.data ?? []).map(t => <option key={t.employee_no} value={t.employee_no}>
        {[t.full_name_en, t.employee_no, t.job_title, t.workshop].filter(Boolean).join(' · ')}{t.staff_status === 'away' ? ' · ' + tr('Away') : ''} ({t.open_jobs})</option>)}</Text>
    <div className="wide"><Text label="Instructions" {...f.bind('work_desc')} /></div>
    <button type="submit" disabled={busy}><T>Assign</T></button></form>
}
function Release({ w, employee, onDone }) {
  const { send, busy, notice } = useSend(onDone)
  return <>{notice}<button type="button" className="link" disabled={busy}
    onClick={() => send('del', `/maintenance/work-orders/${w.work_order_id}/technicians/${encodeURIComponent(employee)}`)}><T>Release</T></button></>
}
function Hours({ w, own, onDone }) {
  const f = useForm({ employee_no: '', work_date: today(), normal_hours: '', ot_hours: '', remarks: '' })
  const { send, busy, notice } = useSend(d => { f.reset(); onDone(d) })
  const { user } = useAuth()
  const already = w.labour.find(l => l.work_date === f.form.work_date && (own ? l.username === user.username : l.employee_no === f.form.employee_no.trim()))
  return <form className="act" onSubmit={e => { e.preventDefault()
      const body = f.body()
      send('post', `/maintenance/work-orders/${w.work_order_id}/hours`, { ...body, normal_hours: body.normal_hours ?? 0, ot_hours: body.ot_hours ?? 0 }) }}>
    {notice}{!own && <Text label="Technician number" required {...f.bind('employee_no')} />}
    <Text label="Date" type="date" required max={today()} {...f.bind('work_date')} />
    <Text label="Normal hours" type="number" min="0" max="24" step="0.25" {...f.bind('normal_hours')} />
    <Text label="Overtime" type="number" min="0" max="24" step="0.25" {...f.bind('ot_hours')} />
    <div className="wide"><Text label="Remarks" {...f.bind('remarks')} /></div>
    <button type="submit" disabled={busy}><T>{already ? 'Replace the hours' : 'Book hours'}</T></button>
    {already && <p className="low wide" role="status"><T>Hours are already booked for this day. Saving replaces them. Enter the whole day.</T> ({qty(already.normal_hours)} + {qty(already.ot_hours)})</p>}</form>
}

/* Assets, schedules, technicians ------------------------------------------ */
const ASSET = { asset_code: '', description_en: '', workshop_code: '', unit_no: '', property_id: '', manufacturer: '', model_no: '',
  serial_number: '', in_service_on: '', warranty_until: '', remarks: '' }
function AssetForm({ asset, onDone }) {
  const look = useLookups()
  const f = useForm(asset ? { ...Object.fromEntries(Object.keys(ASSET).slice(1).map(k => [k, asset[k] ?? ''])), is_active: asset.is_active } : ASSET)
  const { send, busy, notice } = useSend(onDone)
  return <form className="form panel" onSubmit={e => { e.preventDefault()
      asset ? send('patch', '/maintenance/assets/' + asset.asset_id, f.body()) : send('post', '/maintenance/assets', f.body()) }}>
    {notice}<div className="grid cols-3">
      {!asset && <Text label="Asset code" required {...f.bind('asset_code')} />}
      <Text label="Description" required {...f.bind('description_en')} />
      <Pick label="Workshop" any="None" options={look.workshops} {...f.bind('workshop_code')} />
      <Text label="Unit number" {...f.bind('unit_no')} /><Pick label="Property" any="From the unit" options={look.properties} {...f.bind('property_id')} />
      <Text label="Manufacturer" {...f.bind('manufacturer')} />
      <Text label="Model" {...f.bind('model_no')} /><Text label="Serial number" {...f.bind('serial_number')} />
      <Text label="In service since" type="date" {...f.bind('in_service_on')} /><Text label="Warranty until" type="date" {...f.bind('warranty_until')} />
      <Text label="Remarks" {...f.bind('remarks')} />{asset && <Check label="In use" {...f.bind('is_active')} />}
    </div><div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button></div></form>
}
export function Assets() {
  const { can } = useAuth()
  const go = useNavigate()
  const [adding, setAdding] = useState(false)
  const list = useList({ path: '/maintenance/assets', rowKey: 'asset_id', search: 'Code, description or serial', fields: { active_only: true }, columns: [
    ['Code', r => <Link to={'/maintenance/assets/' + r.asset_id}>{r.asset_code}</Link>], ['Description', 'description_en'], ['Workshop', 'workshop'],
    ['Unit', 'unit_no'], ['Manufacturer', 'manufacturer'], ['Last service', r => day(r.last_pm_on)], ['Next service', r => day(r.next_due_on)], ['In use', r => <T>{r.is_active ? 'Yes' : 'No'}</T>]] })
  return <MaintPage title="Assets" sub="Equipment the buildings depend on" actions={can('runWork') &&
      <button type="button" onClick={() => setAdding(!adding)}><T>{adding ? 'Cancel' : 'New asset'}</T></button>}>
    {adding && <AssetForm onDone={a => go('/maintenance/assets/' + a.asset_id)} />}{list.view(bind =>
        <Check label="Active only" {...bind('active_only')} />)}</MaintPage>
}
export function Asset() {
  const { id } = useParams()
  const { can } = useAuth()
  const look = useLookups()
  const [editing, setEditing] = useState(false)
  const [state, retry] = useAsync(signal => api.get('/api/v1/maintenance/assets/' + id, { signal }), [id])
  const [moving, setMoving] = useState(null)
  const done = () => { setEditing(false); retry() }
  return <MaintPage title="Asset" actions={can('runWork') && <button type="button" onClick={() => setEditing(!editing)}><T>{editing ? 'Cancel' : 'Edit'}</T></button>}>
    <Resource state={state} onRetry={retry}>{a => <>
      {editing ? <AssetForm asset={a} onDone={done} /> : <Section title={`${a.asset_code} · ${a.description_en}`}><Facts items={[['Workshop', a.workshop], ['Unit', a.unit_no],
        ['Location', a.location_code], ['Part of', a.parent_code], ['Manufacturer', a.manufacturer], ['Model', a.model_no], ['Serial number', a.serial_number],
        ['In service since', a.in_service_on], ['Warranty until', a.warranty_until], ['Last service', a.last_pm_on], ['Last repair', a.last_repair_on], ['Remarks', a.remarks]]} /></Section>}
      <Section title="Preventive maintenance"><Table rows={a.schedules} rowKey="schedule_id" none="No schedule, so nothing is raised for this asset." columns={[
          ['Plan', 'plan'], ['Every', r => <>{r.interval_count} <T>{named(r.interval_unit)}</T></>], ['Next due', r => day(r.next_due_on)], ['', r => <Toggle row={r} onDone={retry} />], ['', r => can('runWork') && <button type="button" className="link" onClick={() => setMoving(moving === r.schedule_id ? null : r.schedule_id)}><T>{moving === r.schedule_id ? 'Cancel' : 'Change'}</T></button>]]} />
        {can('runWork') && moving && a.schedules.some(s => s.schedule_id === moving) && <EditSchedule key={moving} row={a.schedules.find(s => s.schedule_id === moving)} onDone={() => { setMoving(null); retry() }} />}
        {can('runWork') && !moving && <NewSchedule asset={a} look={look} onDone={retry} />}</Section>
      <Section title="Meter readings"><Table rows={a.meters} none="No readings." columns={[['Meter', 'meter_name'], ['Reading', r => qty(r.reading) + ' ' + r.unit_of_measure, 'num'],
          ['Date', 'read_on'], ['Read by', 'read_by']]} />{can('doWork') && <Reading asset={a} onDone={retry} />}</Section>
      <Section title="Work orders"><Table rows={a.work_orders} rowKey="work_order_id" columns={[['Number', r => <Link to={'/maintenance/work-orders/' + r.work_order_id}>{r.work_order_no}</Link>],
          ['Requested', 'request_date'], ['Work requested', 'work_requested'], ['Status', r => <Status code={r.status_code} />]]} /></Section>
    </>}</Resource></MaintPage>
}
function NewSchedule({ asset, look, onDone }) {
  const f = useForm({ plan_code: '', interval_count: 1, interval_unit: 'month', next_due_on: '', work_desc: '' })
  const { send, busy, notice } = useSend(() => { f.reset(); onDone() })
  return <form className="act" onSubmit={e => { e.preventDefault(); send('post', '/maintenance/schedules', { ...f.body(), asset_id: asset.asset_id }) }}>
    {notice}<Pick label="Plan" any="Choose" required options={look.plans} {...f.bind('plan_code')} />
    <Text label="Every" type="number" min="1" max="365" required {...f.bind('interval_count')} />
    <Pick label="Interval" options={['day', 'week', 'month', 'year']} {...f.bind('interval_unit')} />
    <Text label="First due" type="date" required {...f.bind('next_due_on')} /><div className="wide"><Text label="Instructions" {...f.bind('work_desc')} /></div>
    <button type="submit" disabled={busy}><T>Add schedule</T></button></form>
}
function EditSchedule({ row, onDone }) {
  const f = useForm({ interval_count: row.interval_count, interval_unit: row.interval_unit === 'meter' ? 'month' : row.interval_unit,
    next_due_on: row.next_due_on ?? '', work_desc: row.work_desc ?? '', reason: '', move_rhythm: false })
  const { send, busy, notice } = useSend(onDone)
  const moved = Boolean(row.next_due_on) && f.form.next_due_on !== row.next_due_on
  function submit(e) {
    e.preventDefault()
    const body = f.changed()
    if (!moved) { delete body.reason; delete body.move_rhythm }
    return Object.keys(body).length ? send('patch', '/maintenance/schedules/' + row.schedule_id, body) : onDone()
  }
  return <form className="act" onSubmit={submit}>
    {notice}<b>{row.plan}</b><Text label="Every" type="number" min="1" max="365" required {...f.bind('interval_count')} />
    <Pick label="Interval" options={['day', 'week', 'month', 'year']} {...f.bind('interval_unit')} />
    <Text label="Next due" type="date" required {...f.bind('next_due_on')} /><div className="wide"><Text label="Instructions" {...f.bind('work_desc')} /></div>
    {moved && <><div className="wide"><Text label="Why the visit is moved" required {...f.bind('reason')} /></div>
      <Check label="Count the later visits from this date too" {...f.bind('move_rhythm')} /></>}
    <button type="submit" disabled={busy}><T>Save</T></button></form>
}
function Toggle({ row, onDone }) {
  const { can } = useAuth()
  const { send, busy, notice } = useSend(onDone)
  if (!can('runWork')) return <T>{row.is_enabled ? 'On' : 'Off'}</T>
  return <>{notice}<button type="button" className="link" disabled={busy} onClick={() => send('patch', '/maintenance/schedules/' + row.schedule_id, { is_enabled: !row.is_enabled })}>
    <T>{row.is_enabled ? 'Switch off' : 'Switch on'}</T></button></>
}
function Reading({ asset, onDone }) {
  const f = useForm({ meter_name: asset.meters[0]?.meter_name ?? 'Run hours', unit_of_measure: asset.meters[0]?.unit_of_measure ?? 'h', reading: '', read_on: today() })
  const { send, busy, notice } = useSend(() => { f.reset(); onDone() })
  return <form className="act" onSubmit={e => { e.preventDefault(); send('post', `/maintenance/assets/${asset.asset_id}/readings`, f.body()) }}>
    {notice}<Text label="Meter" required {...f.bind('meter_name')} /><Text label="Measured in" required {...f.bind('unit_of_measure')} />
    <Text label="Reading" type="number" min="0" step="0.01" required {...f.bind('reading')} /><Text label="Date" type="date" required {...f.bind('read_on')} />
    <button type="submit" disabled={busy}><T>Save reading</T></button></form>
}
export function Schedules() {
  const { can } = useAuth()
  const [result, setResult] = useState(null)
  const list = useList({ path: '/maintenance/schedules', search: 'Asset or plan', rowKey: 'schedule_id', columns: [
    ['Asset', r => <Link to={'/maintenance/assets/' + r.asset_id}>{r.asset_code}</Link>], ['Description', 'asset'], ['Plan', 'plan'],
    ['Every', r => <>{r.interval_count} <T>{named(r.interval_unit)}</T></>], ['Next due', r => day(r.next_due_on)], ['Last raised', r => day(r.last_generated_on)],
    ['', r => <Toggle row={r} onDone={() => list.retry()} />]] })
  const { send, busy, notice } = useSend(d => { setResult(d.raised); list.retry() })
  return <MaintPage title="Preventive maintenance" sub="Due visits become work orders by themselves"
    actions={can('runWork') && <button type="button" disabled={busy} onClick={() => send('post', '/maintenance/schedules/run')}><T>Raise what is due now</T></button>}>
    {notice}{result && <p className="notice success">{result.length ? result.join(', ') : <T>Nothing is due.</T>}</p>}{list.view()}</MaintPage>
}
export function Technicians() {
  const [past, setPast] = useState(false)
  const [state, retry] = useAsync(signal => api.get('/api/v1/maintenance/technicians?active_only=' + !past, { signal }), [past])
  const [editing, setEditing] = useState(null)
  const [adding, setAdding] = useState(false)
  return <MaintPage title="Technicians" sub="Who books hours, with workshop, hourly rate and login"
    actions={<button type="button" onClick={() => { setEditing(null); setAdding(!adding) }}><T>{adding ? 'Cancel' : 'New technician'}</T></button>}>
    {adding && <NewTechnician onDone={() => { setAdding(false); retry() }} />}
    <StaffListAge />
    <Check label="Show past technicians too" checked={past} onChange={e => setPast(e.target.checked)} />
    {editing && <TechnicianForm key={editing.employee_no} person={editing} onDone={() => { setEditing(null); retry() }} />}
    <Resource state={state} onRetry={retry}>{rows => <Section title={past ? 'All technicians' : 'Technicians working here'}><Table rows={rows} rowKey="employee_no" columns={[['Number', 'employee_no'], ['Name', 'full_name_en'],
      ['Position', 'job_title'], ['Department', 'department'], ['Workshop', 'workshop'], ['Login', 'username'], ['Hourly rate', r => r.hourly_rate && sar(r.hourly_rate), 'num'], ['Open jobs', 'open_jobs', 'num'], ['Working here', r => <T>{!r.is_active ? 'No' : r.staff_status === 'away' ? 'Away' : 'Yes'}</T>],
      ['', r => <button type="button" className="link" onClick={() => { setAdding(false); setEditing(r) }}><T>Edit</T></button>]]} /></Section>}</Resource></MaintPage>
}
function NewTechnician({ onDone }) {
  const look = useLookups()
  const f = useForm({ employee_no: '', full_name_en: '', full_name_ar: '', workshop_code: '', username: '', hourly_rate: '' })
  const { send, busy, notice } = useSend(onDone)
  return <form className="form panel" onSubmit={e => { e.preventDefault(); send('post', '/maintenance/technicians', f.body()) }}>
    {notice}<div className="grid cols-3"><Text label="Number" required maxLength="20" pattern="[A-Za-z0-9._\-]+" hint="The number the person has at work" {...f.bind('employee_no')} />
      <Text label="Name" required minLength="2" maxLength="120" {...f.bind('full_name_en')} /><Text label="Name in Arabic" maxLength="120" {...f.bind('full_name_ar')} />
      <Pick label="Workshop" any="None" options={look.workshops} {...f.bind('workshop_code')} /><Text label="Login" hint="A user whose role is Technician" {...f.bind('username')} />
      <Text label="Hourly rate" type="number" min="0" step="0.01" {...f.bind('hourly_rate')} /></div>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button></div></form>
}
function TechnicianForm({ person, onDone }) {
  const listed = ['working', 'away', 'other'].includes(person.staff_status) && Boolean(person.full_name_en)
  const look = useLookups()
  const f = useForm(Object.fromEntries(['full_name_en', 'full_name_ar', 'workshop_code', 'username', 'hourly_rate', 'is_active'].map(k => [k, person[k] ?? ''])))
  const { send, busy, notice } = useSend(onDone)
  function submit(e) {
    e.preventDefault()
    // Only what was changed: this page may have been open since before the office,
    // or the staff list, changed something else.
    const body = f.changed()
    return Object.keys(body).length ? send('patch', '/maintenance/technicians/' + encodeURIComponent(person.employee_no), body) : onDone()
  }
  return <form className="form panel" onSubmit={submit}>
    {notice}<div className="grid cols-3"><Text label="Name" readOnly={listed} hint={listed ? 'From the staff list' : undefined} {...f.bind('full_name_en')} /><Text label="Name in Arabic" {...f.bind('full_name_ar')} />
      <Pick label="Workshop" any="None" options={look.workshops} {...f.bind('workshop_code')} /><Text label="Login" hint="A user whose role is Technician" {...f.bind('username')} />
      <Text label="Hourly rate" type="number" min="0" step="0.01" {...f.bind('hourly_rate')} /><Check label="Working here" {...f.bind('is_active')} /></div>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button></div></form>
}

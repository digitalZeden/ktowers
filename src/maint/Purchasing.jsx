import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, day, sar } from '../lib/api'
import { Resource, useAsync } from '../components/ui'
import { needsAnother, useAuth } from '../lib/useAuth'
import {
  BinPick, Check, Facts, Lines, MaintPage, PartFinder, Pick, Section, Status, SupplierFinder, T, Table, Text, WorkLink, less, named, newLines,
  qty, sendLines, today, useForm, useList, useLookups, useSend, useSettled, when,
} from './common'

/* Suppliers --------------------------------------------------------------- */
export function Suppliers() {
  const { can } = useAuth()
  const [editing, setEditing] = useState(null)
  const list = useList({ path: '/purchasing/suppliers', rowKey: 'supplier_no', search: 'Number, name or VAT number', fields: { active_only: true }, columns: [['Number', 'supplier_no'], ['Name', 'name_en'], ['Contact', 'contact_person'],
    ['Phone', 'phone'], ['City', 'city'], ['VAT number', 'vat_no'], ['Active', r => <T>{r.is_active ? 'Yes' : 'No'}</T>], ['', r => can('buy') && <button type="button" className="link" onClick={() => setEditing(r)}><T>Edit</T></button>]] })
  return <MaintPage title="Suppliers" actions={can('buy') && <button type="button" onClick={() => setEditing(editing ? null : {})}><T>{editing ? 'Cancel' : 'New supplier'}</T></button>}>
    {editing && <SupplierForm key={editing.supplier_no ?? 'new'} supplier={editing} onDone={() => { setEditing(null); list.retry() }} />}{list.view(bind =>
        <Check label="Active only" {...bind('active_only')} />)}</MaintPage>
}
function SupplierForm({ supplier, onDone }) {
  const old = Boolean(supplier.supplier_no)
  const keys = ['name_en', 'name_ar', 'contact_person', 'phone', 'email', 'city', 'vat_no', 'cr_no']
  const f = useForm({ ...(old ? { is_active: supplier.is_active } : { supplier_no: '' }), ...Object.fromEntries(keys.map(k => [k, supplier[k] ?? ''])) })
  const { send, busy, notice } = useSend(onDone)
  function submit(e) {
    e.preventDefault()
    // An imported VAT or CR number may not meet today's format; send only what changed.
    const body = f.body()
    if (old) for (const k of keys) if (body[k] === (supplier[k] ?? null)) delete body[k]
    old ? send('patch', '/purchasing/suppliers/' + encodeURIComponent(supplier.supplier_no), body) : send('post', '/purchasing/suppliers', body)
  }
  return <form className="form panel" onSubmit={submit}>{notice}<div className="grid cols-3">{!old && <Text label="Supplier number" required {...f.bind('supplier_no')} />}
    <Text label="Name" required {...f.bind('name_en')} /><Text label="Name in Arabic" {...f.bind('name_ar')} /><Text label="Contact" {...f.bind('contact_person')} /><Text label="Phone" {...f.bind('phone')} />
    <Text label="Email" type="email" {...f.bind('email')} /><Text label="City" {...f.bind('city')} /><Text label="VAT number" hint="15 digits, starting and ending with 3" {...f.bind('vat_no')} />
    <Text label="CR number" hint="10 digits" {...f.bind('cr_no')} />{old && <Check label="Active" {...f.bind('is_active')} />}</div>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button></div></form>
}

/* Quotations -------------------------------------------------------------- */
const RFQ_LINE = { part_no: '', description: '', uom: '', ordered_qty: '' }
export function Rfqs() {
  const { can } = useAuth()
  const [adding, setAdding] = useState(false)
  const list = useList({ path: '/purchasing/rfqs', rowKey: 'rfq_id', search: 'Number or words', fields: { status: '' }, columns: [['Number', r => <Link to={'/maintenance/rfqs/' + r.rfq_id}>{r.rfq_no}</Link>],
    ['Type', r => <T>{named(r.rfq_type)}</T>], ['Lines', 'lines', 'num'], ['Raised', r => day(r.created_at)], ['Closes', r => r.closes_at && when(r.closes_at)], ['Remarks', 'remarks'], ['Status', r => <Status code={r.status_code} />]] })
  return <MaintPage title="Requests for quotation" actions={can('buy') && <button type="button" onClick={() => setAdding(!adding)}><T>{adding ? 'Cancel' : 'New request'}</T></button>}>
    {adding && <NewRfq />}{list.view(bind => <Pick label="Status" any="Any" options={['issued', 'quoted', 'awarded', 'cancelled']} {...bind('status')} />)}</MaintPage>
}
function NewRfq() {
  const go = useNavigate()
  const look = useLookups()
  const f = useForm({ rfq_type: 'competitive', workshop_code: '', remarks: '' })
  const [lines, setLines] = useState(() => newLines(RFQ_LINE))
  const { send, busy, notice } = useSend(r => go('/maintenance/rfqs/' + r.rfq_id))
  return <form className="form panel" onSubmit={e => { e.preventDefault(); send('post', '/purchasing/rfqs', { ...f.body(), lines: sendLines(lines) }) }}>{notice}
    <div className="grid cols-3"><Pick label="Type" options={['competitive', 'sole_source', 'urgent']} {...f.bind('rfq_type')} /><Pick label="Workshop" any="None" options={look.workshops} {...f.bind('workshop_code')} /><Text label="Remarks" {...f.bind('remarks')} /></div>
    <Lines lines={lines} setLines={setLines} blank={RFQ_LINE}>{(line, set) => <GoodsFields line={line} set={set} />}</Lines>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button></div></form>
}
function GoodsFields({ line, set }) {
  return <><PartFinder value={line.part_no ?? ''} onChange={part_no => set({ part_no })} /><Text label="Or describe it" required={!line.part_no} value={line.description ?? ''} onChange={e => set({ description: e.target.value })} />
    <Text label="Quantity" type="number" min="0.001" step="0.001" required value={line.ordered_qty} onChange={e => set({ ordered_qty: e.target.value })} />
    <Text label="Unit" value={line.uom ?? ''} onChange={e => set({ uom: e.target.value })} /></>
}
export function Rfq() {
  const { id } = useParams()
  const { can } = useAuth()
  const [changed, setChanged] = useState(null)
  const [state, retry] = useAsync(signal => api.get('/api/v1/purchasing/rfqs/' + id, { signal }), [id])
  const { send, busy, notice } = useSend(setChanged)
  const fresh = changed?.rfq_id === Number(id) ? changed : state.data
  return <MaintPage title="Request for quotation"><Resource state={{ ...state, data: fresh }} onRetry={retry}>{r => {
    const open = can('buy') && ['issued', 'quoted', 'awarded'].includes(r.status_code) && !r.orders.length
    return <>{notice}<Section title={r.rfq_no} actions={<Status code={r.status_code} />}><Facts items={[['Type', <T key="t">{named(r.rfq_type)}</T>], ['Raised', when(r.created_at)], ['By', r.created_by], ['Remarks', r.remarks],
        ['Orders', r.orders.length > 0 && r.orders.map(o => <div key={o.purchase_order_id}><Link to={'/maintenance/orders/' + o.purchase_order_id}>{o.po_no}</Link></div>)]].filter(([, v]) => v !== false)} />
        {open && r.status_code === 'awarded' && <div className="act"><button type="button" disabled={busy} onClick={() => send('post', `/purchasing/rfqs/${id}/orders`)}><T>Raise the purchase orders</T></button></div>}</Section>
      {r.lines.map(l => <Section key={l.line_id} title={`${l.line_no}. ${[l.part_no, l.wording].filter(Boolean).join(' · ')} · ${qty(l.ordered_qty)} ${l.uom ?? ''}`}>
        <Table rows={l.quotes} rowKey="quote_id" none="No quotes yet." columns={[['Supplier', r2 => `${r2.supplier_no} · ${r2.supplier}`], ['Price', r2 => sar(r2.unit_price), 'num'], ['Days', 'lead_time_days', 'num'], ['Remarks', 'remarks'],
          ['', r2 => r2.is_awarded ? <Status code="awarded" /> : open && <Award rfq={id} line={l} quote={r2} onDone={setChanged} />]]} />
        {open && <Quote rfq={id} line={l} onDone={setChanged} />}</Section>)}</>
  }}</Resource></MaintPage>
}
function Quote({ rfq, line, onDone }) {
  const f = useForm({ supplier_no: '', unit_price: '', lead_time_days: '', supplier_quote_no: '' })
  const { send, busy, notice } = useSend(d => { f.reset(); onDone(d) })
  return <form className="act" onSubmit={e => { e.preventDefault(); send('post', `/purchasing/rfqs/${rfq}/lines/${line.line_id}/quotes`, f.body()) }}>{notice}
    <SupplierFinder required value={f.form.supplier_no} onChange={supplier_no => f.setForm({ ...f.form, supplier_no })} /><Text label="Unit price, SAR" type="number" min="0" step="0.0001" required {...f.bind('unit_price')} />
    <Text label="Delivery, days" type="number" min="0" {...f.bind('lead_time_days')} /><Text label="Their reference" {...f.bind('supplier_quote_no')} /><button type="submit" disabled={busy}><T>Save quote</T></button></form>
}
function Award({ rfq, line, quote, onDone }) {
  const cheapest = Math.min(...line.quotes.map(q => Number(q.unit_price)))
  const dearer = Number(quote.unit_price) > cheapest
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const { send, busy, notice } = useSend(onDone)
  const go = () => send('post', `/purchasing/rfqs/${rfq}/lines/${line.line_id}/award`, { quote_id: quote.quote_id, reason: reason || null })
  if (asking) return <div className="act">{notice}<Text label="Why not the lowest?" value={reason} onChange={e => setReason(e.target.value)} /><button type="button" disabled={busy || !reason.trim()} onClick={go}><T>Choose this quote</T></button></div>
  return <>{notice}<button type="button" className="link" disabled={busy} onClick={() => dearer ? setAsking(true) : go()}><T>Choose this quote</T></button></>
}

/* Purchase orders --------------------------------------------------------- */
const PO_STATES = ['draft', 'awaiting_pm', 'awaiting_fm', 'awaiting_gm', 'approved', 'sent', 'part_received', 'received', 'closed', 'rejected', 'cancelled']
const PO_LINE = { part_no: '', description: '', uom: '', ordered_qty: '', unit_price: '', discount_amount: 0, vat_rate: 15 }
export function Orders() {
  const { can } = useAuth()
  const go = useNavigate()
  const [adding, setAdding] = useState(false)
  const list = useList({ path: '/purchasing/orders', rowKey: 'purchase_order_id', search: 'Number or supplier', fields: { status: '', waiting_only: false }, columns: [['Number', r => <Link to={'/maintenance/orders/' + r.purchase_order_id}>{r.po_no}</Link>],
    ['Date', r => day(r.po_date)], ['Supplier', 'supplier'], ['Total', r => `${sar(r.total)} ${r.currency}`, 'num'], ['Expected', r => day(r.expected_delivery)], ['Status', r => <Status code={r.status_code} />]] })
  return <MaintPage title="Purchase orders" sub="Property manager, then finance, then general manager" actions={can('buy') && <button type="button" onClick={() => setAdding(!adding)}><T>{adding ? 'Cancel' : 'New order'}</T></button>}>
    {adding && <OrderForm onDone={o => go('/maintenance/orders/' + o.purchase_order_id)} />}
    {list.view(bind => <><Pick label="Status" any="Any" options={PO_STATES} {...bind('status')} /><Check label="Waiting for approval" {...bind('waiting_only')} /></>)}</MaintPage>
}
function OrderForm({ order, onDone }) {
  const awarded = Boolean(order?.rfq_id)
  const f = useForm({ supplier_no: order?.supplier_no ?? '', expected_delivery: order?.expected_delivery ?? '', vendor_offer_ref: order?.vendor_offer_ref ?? '',
    discount_amount: order?.discount_amount ?? 0, freight_amount: order?.freight_amount ?? 0, vendor_comments: order?.vendor_comments ?? '' })
  const [lines, setLines] = useState(() => order ? order.lines.map(l => ({ key: l.line_id, ...Object.fromEntries(Object.keys(PO_LINE).map(k => [k, l[k] ?? ''])) })) : newLines(PO_LINE))
  const { send, busy, notice } = useSend(onDone)
  return <form className="form panel" onSubmit={e => { e.preventDefault()
      const body = f.body()
      if (!awarded) body.lines = sendLines(lines)
      for (const k of ['discount_amount', 'freight_amount']) body[k] ??= 0
      order ? send('patch', '/purchasing/orders/' + order.purchase_order_id, body) : send('post', '/purchasing/orders', body) }}>{notice}
    <div className="grid cols-3">
      {awarded
        ? <div><T>Supplier</T><p>{order.supplier}</p></div>
        : <SupplierFinder required value={f.form.supplier_no} onChange={supplier_no => f.setForm({ ...f.form, supplier_no })} />}
      <Text label="Expected" type="date" {...f.bind('expected_delivery')} />
      <Text label="Their reference" {...f.bind('vendor_offer_ref')} /><Text label="Discount, SAR" type="number" min="0" step="0.01" {...f.bind('discount_amount')} /><Text label="Freight, SAR" type="number" min="0" step="0.01" {...f.bind('freight_amount')} />
      <Text label="Note to the supplier" {...f.bind('vendor_comments')} /></div>
    {awarded ? <p className="pad"><T>Supplier and lines are fixed by the quotation award.</T></p> :
      <Lines lines={lines} setLines={setLines} blank={PO_LINE}>{(line, set) => <><GoodsFields line={line} set={set} />
      <Text label="Unit price, SAR" type="number" min="0" step="0.0001" required value={line.unit_price} onChange={e => set({ unit_price: e.target.value })} />
      <Text label="Discount, SAR" type="number" min="0" step="0.01" required value={line.discount_amount} onChange={e => set({ discount_amount: e.target.value })} />
      <Text label="VAT %" type="number" min="0" max="100" step="0.01" required value={line.vat_rate} onChange={e => set({ vat_rate: e.target.value })} /></>}</Lines>}
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save draft</T></button></div></form>
}
const STAGE = { awaiting_pm: 'maint_approver_pm', awaiting_fm: 'maint_approver_fm', awaiting_gm: 'maint_approver_gm' }
export function Order() {
  const { id } = useParams()
  const { can, user } = useAuth()
  const [editing, setEditing] = useState(false)
  const [changed, setChanged] = useState(null)
  const [state, retry] = useAsync(signal => api.get('/api/v1/purchasing/orders/' + id, { signal }), [id])
  const done = d => { setEditing(false); setChanged(d) }
  const fresh = changed?.purchase_order_id === Number(id) ? changed : state.data
  return <MaintPage title="Purchase order"><Resource state={{ ...state, data: fresh }} onRetry={retry}>{o => {
    const actions = can('buy') ? { draft: ['submit', 'cancel'], awaiting_pm: ['cancel'], awaiting_fm: ['cancel'], awaiting_gm: ['cancel'], approved: ['send', 'cancel'],
      sent: ['cancel'], part_received: ['close'], received: ['close'] }[o.status_code] ?? [] : []
    const received = o.lines.some(l => Number(l.received_qty) > 0)
    return <>{editing ? <><div className="row gap"><button type="button" className="ghost" onClick={() => setEditing(false)}><T>Cancel</T></button></div><OrderForm order={o} onDone={done} /></> : <>
      <Section title={o.po_no} actions={<><Status code={o.status_code} />{can('buy') && o.status_code === 'draft' && <button type="button" className="ghost" onClick={() => setEditing(true)}><T>Edit</T></button>}</>}>
        <Facts items={[['Supplier', `${o.supplier_no} · ${o.supplier}`], ['Date', o.po_date], ['Expected', o.expected_delivery], ['Work order', o.work_order_id && <WorkLink id={o.work_order_id} no={o.work_order_no} />],
          ['RFQ', o.rfq_id ? <Link to={'/maintenance/rfqs/' + o.rfq_id}>{o.rfq_no}</Link> : null],
          ['Received before VAT', sar(o.received_net)], ['Received VAT', sar(o.received_vat)],
          ['Their reference', o.vendor_offer_ref], ['Discount', Number(o.discount_amount) > 0 && sar(o.discount_amount)], ['Freight', Number(o.freight_amount) > 0 && sar(o.freight_amount)], ['Total with VAT', <b key="t">{sar(o.total)} {o.currency}</b>],
          ['Raised by', o.created_by], ['Note to the supplier', o.vendor_comments]].filter(([, v]) => v !== false)} /></Section>
      <Section title="Lines"><Table rows={o.lines} rowKey="line_id" columns={[['Part', r => r.part_no && <Link to={'/maintenance/parts/' + encodeURIComponent(r.part_no)}>{r.part_no}</Link>], ['Description', 'wording'], ['Ordered', r => qty(r.ordered_qty), 'num'],
        ['Received', r => qty(r.received_qty), 'num'], ['Price', r => sar(r.unit_price), 'num'], ['VAT %', r => qty(r.vat_rate), 'num'], ['Line total', r => sar(r.line_total), 'num']]} /></Section></>}
      {STAGE[o.status_code] && [STAGE[o.status_code], 'admin'].includes(user.role) && !(needsAnother(user) && [...o.prepared_by, ...o.approvals.map(a => a.decided_by)].includes(user.username)) && <Decision key={o.status_code} o={o} justChanged={Boolean(changed)} onDone={done} />}
      {actions.length > 0 && !editing && <NextStep key={'n' + o.status_code} o={o} actions={actions} onDone={done} />}
      {can('keepStores') && ['approved', 'sent', 'part_received'].includes(o.status_code) && !(needsAnother(user) && o.prepared_by.includes(user.username)) && <Receive key={'r' + o.receipts.map(r => r.status_code).join()} o={o} onDone={done} />}
      <Section title="Approvals"><Table rows={o.approvals} none="Not decided yet." columns={[['Stage', r => <T>{named(r.stage)}</T>], ['Decision', r => <Status code={r.decision} />], ['By', 'full_name'], ['When', r => when(r.decided_at)], ['Remarks', 'remarks']]} /></Section>
      <Section title="Receipts"><Table rows={o.receipts} rowKey="goods_receipt_id" none="Nothing received yet." columns={[['Number', 'grn_no'], ['Date', 'received_on'], ['Warehouse', 'warehouse_code'], ['Supplier invoice', 'supplier_invoice_no'], ['By', 'received_by'], ['Remarks', 'remarks'],
        ['', r => r.reversed_at ? <><b><T>Reversed</T></b> · {r.reversed_by} · {when(r.reversed_at)} · {r.reversal_reason}</>
          : can('keepStores') && r.warehouse_code && r.status_code === 'posted' && !(needsAnother(user) && o.prepared_by.includes(user.username)) ? <Reverse o={o} receipt={r} onDone={done} /> : '']]} /></Section>
      <Section title="Payment requests"><Table rows={o.payments} rowKey="payment_request_id" none="None raised." columns={[['Number', 'request_no'], ['Amount', r => sar(r.amount), 'num'], ['VAT', r => sar(r.vat_amount), 'num'], ['Status', r => <Status code={r.status_code} />]]} />
        {can('buy') && received && !o.legacy_ref && <Pay o={o} onDone={done} />}</Section></>
  }}</Resource></MaintPage>
}
function Reverse({ o, receipt, onDone }) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const { send, busy, notice } = useSend(onDone)
  if (!asking) return <button type="button" className="link" onClick={() => setAsking(true)}><T>Reverse</T></button>
  return <form className="act" onSubmit={e => { e.preventDefault(); send('post', `/purchasing/orders/${o.purchase_order_id}/receipts/${receipt.goods_receipt_id}/reverse`, { reason }) }}>{notice}
    <Text label="Why is it wrong?" required minLength={3} value={reason} onChange={e => setReason(e.target.value)} />
    <button type="submit" disabled={busy}><T>Reverse receipt</T></button><button type="button" className="ghost" onClick={() => setAsking(false)}><T>Cancel</T></button></form>
}
function Decision({ o, justChanged, onDone }) {
  const f = useForm({ remarks: '' })
  const { send, busy: sending, notice } = useSend(onDone)
  const settled = useSettled(justChanged)
  const busy = sending || !settled
  const go = decision => send('post', `/purchasing/orders/${o.purchase_order_id}/decision`, { ...f.body(), decision, seen: o.status_code })
  return <Section title="Your decision">{notice}<div className="act"><div className="wide"><Text label="Note" hint="Needed when rejecting" {...f.bind('remarks')} /></div>
    <button type="button" disabled={busy} onClick={() => go('approved')}><T>Approve</T></button><button type="button" className="ghost" disabled={busy} onClick={() => go('rejected')}><T>Reject</T></button></div></Section>
}
const PO_VERBS = { submit: 'Send for approval', send: 'Mark as sent to supplier', close: 'Close order', cancel: 'Cancel order' }
function NextStep({ o, actions, onDone }) {
  const f = useForm({ remarks: '' })
  const { send, busy, notice } = useSend(onDone)
  return <section className="panel">{notice}<div className="act">{actions.some(a => a === 'cancel' || a === 'close') && <div className="wide"><Text label="Note" hint="Needed when cancelling" {...f.bind('remarks')} /></div>}
    {actions.map(a => <button key={a} type="button" className={a === 'cancel' ? 'ghost' : ''} disabled={busy}
      onClick={() => send('post', `/purchasing/orders/${o.purchase_order_id}/action`, { ...f.body(), action: a })}><T>{PO_VERBS[a]}</T></button>)}</div></section>
}
function Receive({ o, onDone }) {
  const look = useLookups()
  const left = o.lines.filter(l => Number(l.received_qty) < Number(l.ordered_qty))
  const f = useForm({ warehouse_code: '', delivery_note_no: '', supplier_invoice_no: '', exchange_rate: '' })
  const [got, setGot] = useState(() => Object.fromEntries(left.map(l => [l.line_id, { received_qty: less(l.ordered_qty, l.received_qty), rejected_qty: 0, location_code: '' }])))
  const { send, busy, notice } = useSend(onDone, { once: true })
  const set = (id, patch) => setGot({ ...got, [id]: { ...got[id], ...patch } })
  return <Section title="Receive goods"><form onSubmit={e => { e.preventDefault()
      send('post', `/purchasing/orders/${o.purchase_order_id}/receive`, { ...f.body(), lines: left.filter(l => Number(got[l.line_id].received_qty) > 0).map(l => ({ line_id: l.line_id, ...got[l.line_id],
        rejected_qty: got[l.line_id].rejected_qty || 0, location_code: got[l.line_id].location_code || null })) }) }}>{notice}
    <div className="act"><Pick label="Warehouse" any="Choose" required options={look.warehouses} {...f.bind('warehouse_code')} /><Text label="Delivery note" {...f.bind('delivery_note_no')} /><Text label="Supplier invoice" {...f.bind('supplier_invoice_no')} />
      {o.currency !== 'SAR' && <Text label="Rate to riyals" type="number" min="0.000001" step="0.000001" required {...f.bind('exchange_rate')} />}</div>
    <div className="lines pad">{left.map(l => <fieldset className="line-row" key={l.line_id}><legend>{[l.part_no, l.wording].filter(Boolean).join(' · ')}</legend>
      <Text label="Arrived" type="number" min="0" step="0.001" value={got[l.line_id].received_qty} onChange={e => set(l.line_id, { received_qty: e.target.value })} />
      <Text label="Of which rejected" type="number" min="0" step="0.001" value={got[l.line_id].rejected_qty} onChange={e => set(l.line_id, { rejected_qty: e.target.value })} />
      {l.part_no && <BinPick warehouse={f.form.warehouse_code} required={Number(got[l.line_id].received_qty) > 0} value={got[l.line_id].location_code} onChange={e => set(l.line_id, { location_code: e.target.value })} />}</fieldset>)}</div>
    <div className="act"><button type="submit" disabled={busy}><T>Receive</T></button></div></form></Section>
}
function Pay({ o, onDone }) {
  const f = useForm({ invoice_no: '', invoice_date: today(), amount: '', vat_amount: '', description: '' })
  const { send, busy, notice } = useSend(d => { f.reset(); onDone(d) })
  return <form className="act" onSubmit={e => { e.preventDefault(); const body = f.body(); send('post', `/purchasing/orders/${o.purchase_order_id}/payments`, { ...body, vat_amount: body.vat_amount ?? 0 }) }}>{notice}
    <Text label="Supplier invoice" required {...f.bind('invoice_no')} /><Text label="Invoice date" type="date" required {...f.bind('invoice_date')} /><Text label="Amount before VAT" type="number" min="0" step="0.01" required {...f.bind('amount')} />
    <Text label="VAT" type="number" min="0" step="0.01" {...f.bind('vat_amount')} /><div className="wide"><Text label="For" required minLength={3} {...f.bind('description')} /></div><button type="submit" disabled={busy}><T>Request payment</T></button></form>
}

/* Payment requests -------------------------------------------------------- */
export function Payments() {
  const { user } = useAuth()
  const list = useList({ path: '/purchasing/payments', rowKey: 'payment_request_id', search: 'Number, invoice or supplier', fields: { status: '' }, columns: [['Number', 'request_no'], ['Supplier', 'supplier'],
    ['Order', r => r.purchase_order_id && <Link to={'/maintenance/orders/' + r.purchase_order_id}>{r.po_no}</Link>], ['Supplier invoice', 'invoice_no'], ['Amount', r => sar(r.amount), 'num'], ['VAT', r => sar(r.vat_amount), 'num'],
    ['Requested', r => day(r.requested_at)], ['Status', r => <Status code={r.status_code} />], ['ERP reference', 'export_ref'], ['Remarks', 'remarks'], ['', r => <PayStep row={r} own={needsAnother(user) && r.requested_by === user.username} role={user.role} onDone={() => list.retry()} />]] })
  return <MaintPage title="Payment requests" sub="The ERP pays. This is the approved list it works from.">{list.view(bind => <Pick label="Status" any="Any" options={['draft', 'approved', 'exported', 'paid', 'rejected', 'cancelled']} {...bind('status')} />)}</MaintPage>
}
function PayStep({ row, own, role, onDone }) {
  const [step, setStep] = useState('')
  const [reference, setReference] = useState('')
  const { send, busy, notice } = useSend(() => { setStep(''); onDone() })
  const steps = row.status_code === 'draft' && !own && ['maint_approver_fm', 'admin'].includes(role) ? ['approve', 'reject'] : row.status_code === 'approved' && ['finance', 'maint_approver_fm', 'admin'].includes(role) ? ['export', ...(role === 'finance' ? [] : ['withdraw'])] : []
  const labels = { approve: 'Approve', reject: 'Reject', export: 'Sent to ERP', withdraw: 'Withdraw' }
  const go = action => send('post', `/purchasing/payments/${row.payment_request_id}/action`, { action, reference: reference || null })
  if (step) return <div className="act">{notice}<Text label={step === 'export' ? 'ERP reference' : 'Reason'} value={reference} onChange={e => setReference(e.target.value)} /><button type="button" disabled={busy || !reference.trim()} onClick={() => go(step)}><T>{labels[step]}</T></button></div>
  return <>{notice}{steps.map(s => <button key={s} type="button" className="link" disabled={busy} onClick={() => s === 'approve' ? go(s) : setStep(s)}><T>{labels[s]}</T></button>)}</>
}

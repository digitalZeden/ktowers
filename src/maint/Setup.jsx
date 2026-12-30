import { useState } from 'react'
import { api } from '../lib/api'
import { Resource, useAsync } from '../components/ui'
import { useAuth } from '../lib/useAuth'
import { Check, MaintPage, Pick, Section, T, Table, Text, refreshLookups, useForm, useLookups, useSend } from './common'

const CODE = { required: true, maxLength: 20, pattern: '[A-Za-z0-9._\\-]+', hint: 'Letters, digits, dot and dash' }

/** What Maintenance needs before its first job. Everything here has a code that
 *  stays; a row that is no longer used is switched off, never removed. */
export function MaintSetup() {
  const { can } = useAuth()
  return <MaintPage title="Maintenance setup" sub="Enter these once, before the first stock and the first service">
    {can('keepStores') && <Warehouses />}
    {can('runWork') && <Plans />}
  </MaintPage>
}

function Form({ start, path, children, onDone, onCancel }) {
  const f = useForm(start)
  const { send, busy, notice } = useSend(() => { refreshLookups(); onDone() })
  return <form className="form panel" onSubmit={e => { e.preventDefault(); const { body, url } = path(f.body()); send('put', url, body) }}>
    {notice}<div className="grid cols-3">{children(f)}<Check label="In use" {...f.bind('is_active')} /></div>
    <div className="form-actions"><button type="submit" disabled={busy}><T>Save</T></button>
      <button type="button" className="ghost" onClick={onCancel}><T>Cancel</T></button></div></form>
}

const inUse = ['In use', r => <T>{r.is_active ? 'Yes' : 'No'}</T>]
const Open = ({ onClick, children }) => <button type="button" className="link" onClick={onClick}>{children}</button>

function Warehouses() {
  const look = useLookups()
  const [state, retry] = useAsync(signal => api.get('/api/v1/stores/warehouses', { signal }))
  const [store, setStore] = useState(null)
  const [bin, setBin] = useState(null)
  const close = () => { setStore(null); setBin(null) }
  const done = () => { close(); retry() }
  const newStore = () => { setBin(null); setStore({ isNew: true, warehouse_code: '', name_en: '', name_ar: '', property_id: '', is_active: true }) }
  const newBin = w => { setStore(null); setBin({ isNew: true, warehouse_code: w.warehouse_code, location_code: '', description_en: '', description_ar: '', is_active: true }) }
  const fields = (row, names) => Object.fromEntries(names.map(k => [k, row[k] ?? '']))
  return <>
    <Section title="Warehouses" actions={<button type="button" onClick={newStore}><T>New warehouse</T></button>}>
      <Resource state={state} onRetry={retry}>{rows => <Table rows={rows} rowKey="warehouse_code" none="No warehouses yet. Add the first one, then its bins." columns={[
        ['Code', r => <Open onClick={() => { setBin(null); setStore(r) }}>{r.warehouse_code}</Open>], ['Name', 'name_en'], ['Name in Arabic', 'name_ar'], ['Property', 'property'],
        ['Bins', r => <div className="row gap">{r.bins.map(b => <Open key={b.location_code} onClick={() => { setStore(null); setBin({ ...b, warehouse_code: r.warehouse_code }) }}>
          {b.location_code}{!b.is_active && <> (<T>not in use</T>)</>}</Open>)}{r.is_active && <Open onClick={() => newBin(r)}><T>Add a bin</T></Open>}</div>], inUse]} />}</Resource></Section>
    {store && <Form key={'w' + store.warehouse_code} onDone={done} onCancel={close}
      start={fields(store, ['warehouse_code', 'name_en', 'name_ar', 'property_id', 'is_active'])}
      path={({ warehouse_code: code, ...body }) => ({ url: '/stores/warehouses/' + encodeURIComponent(code), body: { ...body, is_new: !!store.isNew } })}>{f => <>
        <Text label="Warehouse code" readOnly={!store.isNew} {...CODE} {...f.bind('warehouse_code')} /><Text label="Name" required maxLength="120" {...f.bind('name_en')} />
        <Text label="Name in Arabic" maxLength="120" {...f.bind('name_ar')} /><Pick label="Property" any="None" options={look.properties} {...f.bind('property_id')} /></>}</Form>}
    {bin && <Form key={'b' + bin.warehouse_code + '/' + bin.location_code} onDone={done} onCancel={close}
      start={fields(bin, ['location_code', 'description_en', 'description_ar', 'is_active'])}
      path={({ location_code: code, ...body }) => ({ url: `/stores/warehouses/${encodeURIComponent(bin.warehouse_code)}/bins/${encodeURIComponent(code)}`, body: { ...body, is_new: !!bin.isNew } })}>{f => <>
        <Text label="Warehouse" readOnly value={bin.warehouse_code} /><Text label="Bin code" readOnly={!bin.isNew} {...CODE} {...f.bind('location_code')} />
        <Text label="Description" required maxLength="120" {...f.bind('description_en')} /><Text label="Description in Arabic" maxLength="120" {...f.bind('description_ar')} /></>}</Form>}
  </>
}

function Plans() {
  const look = useLookups()
  const [state, retry] = useAsync(signal => api.get('/api/v1/maintenance/plans', { signal }))
  const [plan, setPlan] = useState(null)
  return <>
    <Section title="Service plans" actions={<button type="button" onClick={() => setPlan({ isNew: true, plan_code: '', tasks: [], is_active: true })}><T>New plan</T></button>}>
      <Resource state={state} onRetry={retry}>{rows => <Table rows={rows} rowKey="plan_code" none="No service plans yet." columns={[
        ['Code', r => <Open onClick={() => setPlan(r)}>{r.plan_code}</Open>], ['Description', 'description_en'], ['Workshop', 'workshop'],
        ['Steps', r => r.tasks.length, 'num'], inUse]} />}</Resource></Section>
    {plan && <Form key={'p' + plan.plan_code} onDone={() => { setPlan(null); retry() }} onCancel={() => setPlan(null)}
      start={{ plan_code: plan.plan_code, description_en: plan.description_en ?? '', description_ar: plan.description_ar ?? '',
        workshop_code: plan.workshop_code ?? '', tasks: plan.tasks.join('\n'), is_active: plan.is_active }}
      path={({ plan_code: code, tasks, ...body }) => ({ url: '/maintenance/plans/' + encodeURIComponent(code),
        body: { ...body, tasks: (tasks ?? '').split('\n').map(t => t.trim()).filter(Boolean), is_new: !!plan.isNew } })}>{f => <>
        <Text label="Plan code" readOnly={!plan.isNew} {...CODE} {...f.bind('plan_code')} /><Text label="Description" required maxLength="200" {...f.bind('description_en')} />
        <Text label="Description in Arabic" maxLength="200" {...f.bind('description_ar')} /><Pick label="Workshop" any="None" options={look.workshops} {...f.bind('workshop_code')} />
        <Text label="Steps, one on each line" as="textarea" rows="5" hint="They are written on every work order of this plan" {...f.bind('tasks')} /></>}</Form>}
  </>
}

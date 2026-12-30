import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/useAuth'
import { DeskHeader, Grid, Panel, Report, money, statusNames, stockNames } from './common'
import { Communication, Deposits, RentDetails, Transactions } from './InquiryPanels'

function Fields({ items }) {
  return <dl className="desk-fields">{items.map(([name, value]) =>
    <div key={name}><dt>{name}</dt><dd dir="auto">{value || value === 0 ? value : '—'}</dd></div>)}</dl>
}

function Unit({ unit: u, contract: c, tr, ar }) {
  return <Panel title={tr('Unit information', 'معلومات الوحدة')}
    actions={<Link to={'/units/' + u.unit_id}>{tr('Unit details', 'تفاصيل الوحدة')}</Link>}>
    <Fields items={[
      [tr('Description', 'الوصف'), ar ? u.description_ar || u.description_en : u.description_en || u.description_ar],
      [tr('Store', 'المحل'), c?.store_name], [tr('Location', 'الموقع'), u.location],
      [tr('Category', 'الفئة'), u.category], [tr('Class', 'التصنيف'), u.unit_class],
      [tr('Area (m²)', 'المساحة (م²)'), money(u.area_sqm)],
      [tr('Extension', 'التحويلة'), [u.ext_1, u.ext_2].filter(Boolean).join(' / ')],
      [tr('Bedrooms', 'غرف النوم'), u.bedrooms], [tr('Floor', 'الطابق'), u.floor_level],
    ]}/>
  </Panel>
}

function Actions({ unit, contract: c, tr }) {
  const { can } = useAuth()
  const path = '/leases/' + c.lease_ref
  const context = { unit_id: unit.unit_id, lease_id: c.lease_id, lease_ref: c.lease_ref }
  const tenant = { tenant_id: c.tenant_id, tenant_ref: c.tenant_ref, display_name: c.tenant }
  return <div className="desk-actions no-print">
    {can('bill') && <Link className="btn primary" to="/receipts" state={{ ...context, tenant }}>{tr('Make receipt voucher', 'إنشاء سند قبض')}</Link>}
    <Link className="btn" to={path + '#documents'}>{tr('Document manager', 'إدارة المستندات')}</Link>
    <Link className="btn" to={'/tenant-balance?tenant=' + c.tenant_ref}>{tr('Tenant aging', 'أعمار الديون')}</Link>
    <Link className="btn" to={'/registers?name=Tenant%20statement&lease=' + c.lease_ref}>{tr('Statement of account', 'كشف الحساب')}</Link>
    <a className="btn" href="#communications">{tr('Tenant communication', 'التواصل مع المستأجر')}</a>
    {can('handOverKeys') && <Link className="btn" to="/keys" state={context}>{tr('Master key', 'المفتاح الرئيسي')}</Link>}
    {can('writeMasters') && <Link className="btn" to="/move-outs" state={context}>{tr('Move out', 'إخلاء الوحدة')}</Link>}
  </div>
}

function Tenant({ data, tr }) {
  const c = data.contract
  return <>
    <Panel title={tr('Tenant information', 'معلومات المستأجر')}
      actions={<Link to={'/tenants/' + c.tenant_ref}>{tr('Tenant details', 'تفاصيل المستأجر')}</Link>}>
      <Fields items={[
        [tr('Tenant ID', 'رقم المستأجر'), c.tenant_ref], [tr('Name', 'الاسم'), c.tenant],
        [tr('Arabic name', 'الاسم العربي'), c.company_name_ar], [tr('National ID', 'رقم الهوية'), c.id_no],
        [tr('ID expiry', 'انتهاء الهوية'), c.id_expiry_date], [tr('Mobile', 'الجوال'), c.mobile],
        [tr('Email', 'البريد الإلكتروني'), c.email],
      ]}/>
    </Panel>
    <Panel title={tr('Tenant units', 'وحدات المستأجر')}>
      <Grid headers={[tr('Unit', 'الوحدة'), tr('Lease', 'العقد'), tr('Status', 'الحالة'), tr('Balance (SAR)', 'الرصيد')]}
        rows={data.balances.map(r => [
          r.unit_id ? <Link key={r.unit_id} to={'/inquiry?unit=' + r.unit_id + '&lease=' + r.lease_id}>{r.unit_no}</Link> : tr('Shared / unassigned', 'مشترك'),
          <Link key={r.lease_id} to={'/leases/' + r.lease_ref}>{r.lease_ref}</Link>,
          r.terminated_date ? tr('Released', 'مخلاة') : statusNames[r.status], money(r.balance)])}
        foot={[tr('Total', 'الإجمالي'), '', '', money(c.total)]}/>
      {data.balances.some(r => !r.unit_id) && <p className="desk-caption">{tr('Invoices covering several units are counted once under Shared.', 'الفواتير المشتركة تحسب مرة واحدة.')}</p>}
    </Panel>
    <Panel title={tr('Parking information', 'معلومات المواقف')} actions={<Link to={'/parking?lease=' + c.lease_id}>{tr('Parking', 'المواقف')}</Link>}>
      <Grid headers={[tr('Bay', 'الموقف'), tr('Card / sticker', 'البطاقة'), tr('Plate', 'اللوحة'), tr('Fee', 'الرسوم')]}
        rows={data.permits.map(p => [p.bay_no, p.sticker_no, p.vehicle_reg, money(p.fee_amount)])} empty={tr('No active parking permit.', 'لا يوجد تصريح ساري.')}/>
    </Panel>
  </>
}

function RecordView({ data, tr, ar, choose, reload }) {
  const { unit, contract: c, contracts } = data
  return <>
    <div className="desk-banner">
      <div><small>{unit.property} · {stockNames[unit.status] || unit.status}</small><h2>{tr('Unit', 'الوحدة')} {unit.unit_no}</h2></div>
      {c && <><div><small>{tr('Lease balance · SAR', 'رصيد العقد · ريال')}</small><strong>{money(c.balance)}</strong></div>
        <div><small>{tr('Tenant total · SAR', 'رصيد المستأجر · ريال')}</small><strong>{money(c.total)}</strong></div></>}
    </div>
    {contracts.length > 1 && <label className="desk-tools">{tr('Lease history', 'سجل العقود')}
      <select value={c.lease_id} onChange={e => choose(unit.unit_id, e.target.value)}>
        {contracts.map(r => <option key={r.lease_id} value={r.lease_id}>{r.lease_ref} · {r.tenant} · {statusNames[r.status]} · {r.commencement_date}</option>)}
      </select></label>}
    {c && <Actions unit={unit} contract={c} tr={tr}/>}
    <div className="inquiry-layout">
      <div>
        <Unit unit={unit} contract={c} tr={tr} ar={ar}/>
        {c && <>
          <Panel title={tr('Lease information', 'معلومات العقد')} actions={<Link to={'/leases/' + c.lease_ref}>{tr('Lease details', 'تفاصيل العقد')}</Link>}>
            <Fields items={[[tr('Lease', 'رقم العقد'), c.lease_ref], [tr('Status', 'الحالة'), statusNames[c.status]],
              [tr('Start', 'البداية'), c.commencement_date], [tr('Expiry', 'النهاية'), c.expiry_date],
              [tr('Ejar ID', 'رقم إيجار'), c.ejar_contract_id], [tr('Lawyer case', 'رقم القضية'), c.lawyer_case_id],
              [tr('Lease type', 'نوع العقد'), c.lease_type], [tr('Terminated', 'تاريخ الإنهاء'), c.terminated_date]]}/>
          </Panel>
          <RentDetails data={data} tr={tr}/>
        </>}
      </div>
      {c ? <div><Tenant data={data} tr={tr}/><Deposits data={data} tr={tr}/><Transactions data={data} tr={tr}/></div> :
        <p>{tr('No lease is linked to this unit.', 'لا يوجد عقد مرتبط بهذه الوحدة.')}</p>}
    </div>
    {c && <Communication data={data} tr={tr} reload={reload}/>}
  </>
}

export default function Inquiry() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [ar, setAr] = useState(false)
  const [rev, setRev] = useState(0)
  const reload = () => setRev(n => n + 1)
  const unit = params.get('unit')
  const lease = params.get('lease')
  const choose = (id, ref) => setParams({ unit: String(id), ...(ref ? { lease: String(ref) } : {}) })
  const tr = (en, arabic) => ar ? arabic : en
  const search = params.get('q')
  return <div className="desk inquiry" dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
    <DeskHeader title={tr('Unit / lease inquiry', 'استعلام الوحدة والعقد')} refresh={reload} arabic={ar}>
      <select aria-label="Language" value={ar ? 'ar' : 'en'} onChange={e => setAr(e.target.value === 'ar')}>
        <option value="en">English</option><option value="ar">العربية</option>
      </select>
    </DeskHeader>
    <form className="desk-tools no-print" onSubmit={e => {e.preventDefault(); if (query.trim()) setParams({ q: query.trim() })}}>
      <input aria-label="Find unit or lease" maxLength={100} value={query} onChange={e => setQuery(e.target.value)}
        placeholder={tr('Unit no., lease, tenant or store', 'رقم الوحدة أو العقد أو المستأجر أو المحل')}/>
      <button className="btn primary" disabled={!query.trim()}>{tr('Search', 'بحث')}</button>
      <button type="button" className="btn" onClick={() => {setParams({}); setQuery('')}}>{tr('Clear', 'مسح')}</button>
    </form>
    {search && <Report key={[search, rev].join(':')} path={'search?q=' + encodeURIComponent(search)}>{result =>
      <Panel title={tr('Search results', 'نتائج البحث')}>
        <Grid headers={[tr('Unit', 'الوحدة'), tr('Property', 'العقار'), tr('Location', 'الموقع'), tr('Lease', 'العقد'), tr('Tenant', 'المستأجر'), tr('Status', 'الحالة')]}
          rows={result.items.map(r => [<button key={r.unit_id} className="link" onClick={() => choose(r.unit_id, r.lease_id)}>{r.unit_no}</button>,
            r.property, r.location, r.lease_ref, r.tenant || r.store_name, statusNames[r.lease_status] || stockNames[r.status]])}
          empty={tr('No matching units.', 'لم يتم العثور على وحدات.')}/>
        {result.more && <p className="desk-caption">{tr('Showing 50 matches. Narrow the search.', 'يتم عرض 50 نتيجة. حدد البحث.')}</p>}
      </Panel>}</Report>}
    {unit && <Report key={[unit, lease, rev].join(':')} path={'units/' + encodeURIComponent(unit) + (lease ? '?lease_id=' + encodeURIComponent(lease) : '')}>
      {data => <RecordView data={data} tr={tr} ar={ar} choose={choose} reload={reload}/>}
    </Report>}
    {!unit && !search && <p className="desk-caption">{tr('Search for a unit or select one in the dashboard to view contract history, balances and activity.', 'ابحث عن وحدة أو اخترها من لوحة التأجير لعرض العقود والأرصدة والحركات.')}</p>}
  </div>
}

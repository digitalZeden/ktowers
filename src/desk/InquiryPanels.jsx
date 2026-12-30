import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, day } from '../lib/api'
import { useAuth } from '../lib/useAuth'
import { Notice, useSave } from '../components/ui'
import { Grid, Panel, money } from './common'

const total = values => values.every(v => v == null) ? null :
  values.reduce((n, v) => n + Math.round(Number(v || 0) * 100), 0) / 100

export function RentDetails({ data, tr }) {
  const c = data.contract
  const single = c.unit_count === 1
  const useContractRate = single && c.billing_months
  const rent = useContractRate ? c.annual_rent : c.unit_rent ?? (single ? c.annual_rent : null)
  const rows = [
    [tr('Rent', 'الإيجار'), rent, c.rent_monthly],
    [tr('Electricity', 'الكهرباء'), c.electricity, c.fee_electricity_mo],
    [tr('TV', 'التلفزيون'), c.tv, c.fee_tv_mo],
    [tr('Management', 'الإدارة'), c.management, c.fee_mgmt_mo],
  ]
  const periods = { 1: tr('Monthly', 'شهري'), 3: tr('Quarterly', 'ربع سنوي'), 6: tr('Semi-annual', 'نصف سنوي'), 12: tr('Annual', 'سنوي') }
  return <>
    <Panel title={tr('Lease rent · SAR', 'إيجار العقد · ريال')}>
      <p className="desk-caption">{tr('Rent type', 'نوع الإيجار')} · {c.rent_type || '—'} · {periods[c.billing_months]} {c.payment_scheme_code && [tr('Scheme', 'خطة السداد'), c.payment_scheme_code].join(' ')}</p>
      <Grid headers={[tr('Unit charge', 'رسوم الوحدة'), tr('Annual', 'سنوي'), tr('Monthly', 'شهري')]}
        rows={rows.map(([label, a, m]) => [label, money(a), money(m)])}
        foot={[tr('Total', 'الإجمالي'), money(total(rows.map(r => r[1]))), money(total(rows.map(r => r[2])))]}/>
      <p className="desk-caption">{tr('Recorded rates only. Contract annual rent', 'القيم المسجلة فقط. إيجار العقد السنوي')} · {money(c.annual_rent)}</p>
    </Panel>
    <Panel title={tr('Other contract charges · SAR', 'الرسوم الأخرى · ريال')}>
      <Grid headers={[tr('Charge', 'البند'), tr('Amount', 'المبلغ')]} rows={[
        [tr('New contract', 'عقد جديد'), money(c.new_contract_charges)],
        [tr('Utilities', 'المرافق'), money(c.utility_charges)],
        [tr('Management', 'الإدارة'), money(c.management_fee)],
        [tr('Parking', 'المواقف'), money(c.parking_fee)]]}/>
    </Panel>
  </>
}

export function Deposits({ data, tr }) {
  const c = data.contract
  const types = { security: tr('Security deposit', 'التأمين'), last_month: tr('Advance rent', 'إيجار مقدم'), parking: tr('Parking', 'المواقف'),
    telephone: tr('Telephone', 'الهاتف'), key: tr('Keys', 'المفاتيح'), misc: tr('Other', 'أخرى') }
  return <Panel title={tr('Deposits · SAR', 'التأمينات · ريال')}>
      <p className="desk-caption">{tr('Contract security', 'تأمين العقد')} {money(c.security_deposit)} · {tr('Advance rent', 'إيجار مقدم')} {money(c.last_month_rent)}</p>
      <Grid headers={[tr('Deposit type', 'نوع التأمين'), tr('Held', 'المحتجز')]}
        rows={data.deposits.map(r => [types[r.kind] || r.kind, money(r.held)])}
        empty={tr('No recorded deposits.', 'لا توجد تأمينات مسجلة.')}/>
  </Panel>
}

export function Transactions({ data, tr }) {
  const tables = [
    [tr('Debits · invoices', 'مدين · فواتير'), data.invoices],
    [tr('Credits · receipt vouchers', 'دائن · سندات القبض'), data.receipts],
    [tr('Credits · credit notes', 'دائن · إشعارات دائنة'), data.credits],
  ]
  return tables.map(([title, items]) =>
    <Panel key={title} title={title} actions={<small>{tr('Last 10', 'آخر ١٠')}</small>}>
      <Grid headers={[tr('Number', 'الرقم'), tr('Date', 'التاريخ'), tr('Type', 'النوع'), tr('Description', 'الوصف'), tr('SAR', 'ريال')]}
        empty={tr('No entries for this lease.', 'لا توجد حركات لهذا العقد.')}
        rows={items.map(r => [r.invoice_id ? <Link key={r.ref} to={'/invoices/' + r.invoice_id}>{r.ref}</Link> : r.ref,
          r.date, r.kind?.replaceAll('_', ' '), r.description, money(r.amount)])}/>
    </Panel>)
}

export function Communication({ data, tr, reload }) {
  const { can } = useAuth()
  const [note, setNote] = useState('')
  const { save, saving, error } = useSave(async() => {
    await api.post('/api/v1/leases/' + data.contract.lease_id + '/diary', { event_type: 'note', note: note.trim() })
    reload()
  })
  const print = () => {
    document.body.classList.add('communication-print')
    try {window.print()} finally {document.body.classList.remove('communication-print')}
  }
  return <div id="communications">
    <Panel title={tr('Tenant communication', 'التواصل مع المستأجر')} actions={
      <button className="btn no-print" onClick={print}>{tr('Communication report', 'تقرير التواصل')}</button>}>
      <p className="desk-caption">{data.unit.unit_no} · {data.contract.lease_ref} · {data.contract.tenant}</p>
      {can('approve') && <form className="desk-tools no-print pad" onSubmit={e => {e.preventDefault(); save()}}>
        <input aria-label="Communication note" value={note} onChange={e => setNote(e.target.value)}
          placeholder={tr('Record a conversation or follow-up', 'إضافة ملاحظة أو متابعة')}/>
        <button className="btn primary" disabled={saving || !note.trim()}>{tr('Save note', 'حفظ الملاحظة')}</button>
      </form>}
      {error && <Notice kind="error">{error}</Notice>}
      <Grid headers={[tr('Date', 'التاريخ'), tr('Note', 'الملاحظة'), tr('By', 'بواسطة'), tr('Recorded', 'تاريخ التسجيل')]}
        rows={data.notes.map(n => [n.event_date, n.note, n.recorded_by, day(n.recorded_at)])}
        empty={tr('No communication notes.', 'لا توجد ملاحظات.')}/>
    </Panel>
  </div>
}

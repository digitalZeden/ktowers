import { Link } from 'react-router-dom'
import { CAN, ROLE_LABELS, isMaintenance, useAuth } from '../lib/useAuth'

/*
 * How to do each job, in the words on the buttons. Who may do it is read from
 * the same table the screens use, so this page cannot promise what a login is
 * refused. [title, screen, permission or roles, steps]
 */
const START = [
  ['Set up your company', '/company', 'administerUsers', [
    'Company Setup: enter the company name, its short mark and the letters invoice numbers begin with. Add your unit classes and payment plans.',
    'Data Code Set: add your unit locations and maintenance locations.',
    'Property Setup: add each property, and under it the invoice type of each location.',
    'Then add the units, the rents, the tenants and the first lease.',
  ]],
  ['Give someone a login', '/users', 'administerUsers', [
    'Open Users and select New user.',
    'Enter a username and the full name, then choose the role. The role decides what the person can do.',
    'Save, and give the person the password shown. It is shown once, and they change it when they first sign in.',
    'A login has one role. The administrator can do every job in Leasing and Maintenance. Everyone else is limited to their role.',
  ]],
]

const LEASING = [
  ['Add a unit', '/units', 'writeMasters', [
    'Unit Record Setup, then New unit.',
    'Choose the property. Enter the unit number, usage, floor, area and monthly rent.',
    'Create unit. It starts as vacant.',
  ]],
  ['Add a tenant', '/tenants', 'writeMasters', [
    'Search first in Tenant Record Setup, so the same tenant is not entered twice.',
    'Select New tenant and choose person or company. The form then shows the fields that apply.',
    'Enter the names, ID or commercial registration, phone and address, and save. The tenant number is given by the system.',
  ]],
  ['Make a lease', '/leases', 'writeMasters', [
    'Lease / Contract Setup, then New lease.',
    'Find the tenant. Choose the property, lease type and period, and enter the dates. Save: this is a draft.',
    'On the lease, add the unit in the Units section.',
    'Enter the annual rent, any service charges and the payment scheme.',
    'Read the list under Workflow. It names everything still missing.',
    'Select Submit for approval.',
  ]],
  ['Approve a lease', '/leases', 'approve', [
    'Open the lease that is waiting for approval and check the terms.',
    'Under Workflow select Approve, or Reject with a reason to send it back.',
    'Whoever set the lease up cannot approve it, unless they are the administrator.',
  ]],
  ['Renew a lease', '/leases', 'writeMasters', [
    'Open the active or expired lease and select Renew.',
    'Enter the new dates. A new draft is made with the same terms, linked to the old lease.',
    'Change the rent on the draft if it is different.',
    'Submit it for approval like any other lease.',
  ]],
  ['Raise an invoice', '/raise-invoices', 'bill', [
    'View / Raise Invoices, then Raise invoices.',
    'Enter the lease reference and select Open.',
    'Choose the date under Up to and select Generate charges. They appear under Charges on this lease.',
    'Enter the issue date and payment terms, then Raise invoice.',
    'An issued invoice is not edited. To correct it, open it and raise a credit note.',
  ]],
  ['Record a payment', '/receipts', 'bill', [
    'Cash Management, then fill in Record receipt.',
    'Find the tenant and select them. The button stays off until you do.',
    'Enter a reference, the amount, date and method, with the bank reference or cheque number.',
    'Record receipt, and confirm.',
  ]],
  ['Parking, keys and residents', '/parking', 'handOverKeys', [
    'These are under Residential Services.',
    'Parking status: choose the lease and bay, enter the car and the refundable deposit, then Issue sticker.',
    'Security keys: enter the Unit ID, the number of keys and who received them. Mark them returned when they come back.',
    'Residents: a leasing clerk, leasing manager or administrator registers who lives in the unit, with dependents and vehicles.',
  ]],
  ['Move a tenant out', '/move-outs', 'writeMasters', [
    'Move-Out Process, then Open a move-out.',
    'Enter the lease reference, Unit ID, date and reason, and select Open settlement.',
    'Add a line for each charge or credit, such as damage or the deposit to refund.',
    'Security, a leasing manager or an administrator records the clearance. Finance, a leasing manager or an administrator selects Settle.',
  ]],
]

const MAINTENANCE = [
  ['Set up warehouses and service plans', '/maintenance/setup', 'setUpMaintenance', [
    'Do this once, before the first stock and the first service.',
    'Maintenance Setup, then New warehouse. Enter a short code and a name, and save.',
    'Select Add a bin beside the warehouse. Every part lies in a bin, so each warehouse needs at least one.',
    'Select New plan for each kind of service. Write its steps, one on each line.',
    'A storekeeper sets up warehouses, a supervisor sets up plans. The maintenance manager and the administrator can do both.',
    'To stop using something, select its code and clear In use. A bin must be empty first.',
  ]],
  ['Raise a work order', '/maintenance/work-orders', 'raiseWork', [
    'Work Orders, then New work order.',
    'Choose the type, priority and workshop. Enter the unit number, or leave it blank for a common area and choose the property.',
    'Say who asked, their phone and what is wrong.',
    'Select Raise work order. The number is given by the system.',
  ]],
  ['Assign and finish a work order', '/maintenance/work-orders', 'doWork', [
    'Open the work order. A supervisor chooses a technician under Technicians and selects Assign.',
    'Under Next step choose Start, then Save. Use Put on hold with a reason if the work has to wait.',
    'A supervisor can correct the unit, priority or workshop with Edit until the order is closed.',
    'Enter the time under Hours and select Book hours.',
    'When it is done choose Complete, say what was done and Save.',
    'The supervisor checks it and chooses Close. Reopen sends it back.',
  ]],
  ['Ask for material', '/maintenance/vouchers', 'askMaterial', [
    'On the work order select Request material. The voucher is then tied to that job.',
    'Choose the warehouse, add each part and quantity, and select Send for approval.',
  ]],
  ['Approve and issue material', '/maintenance/vouchers', ['maint_supervisor', 'maint_storekeeper', 'maint_manager', 'admin'], [
    'A supervisor opens the voucher and selects Approve. The maintenance manager gives the final approval.',
    'The storekeeper opens the approved voucher, checks the quantities and selects Issue. Stock goes down at once.',
    'Unused material comes back on the same voucher with Take back into stock.',
    'Nobody approves their own request, gives both approvals, or issues what they approved. Only the administrator may.',
  ]],
  ['Add a part, count or move stock', '/maintenance/parts', 'keepStores', [
    'Parts and Stock, then New part. Enter the part number, description, unit and type.',
    'To correct a quantity, open the part and select Record a count. Enter what is on the shelf with a reason, then Save count.',
    'To move it, open the part and select Move to another bin. Enter the two warehouses, the bins and the quantity, then Move.',
  ]],
  ['Buy: ask suppliers for prices', '/maintenance/rfqs', 'buy', [
    'Requests for Quotation, then New request. Add each part, or describe what is needed, with the quantity.',
    'Open the request and enter each supplier\u2019s price under its line with Save quote.',
    'Select Choose this quote on the best one. Say why if it is not the lowest.',
    'Select Raise the purchase orders. One draft order is made for each chosen supplier.',
  ]],
  ['Buy: make a purchase order', '/maintenance/orders', 'buy', [
    'Without quotations, open Purchase Orders and select New order.',
    'Choose the supplier, add the lines with quantity and price, and select Save draft.',
    'Open the draft and select Send for approval.',
    'After three approvals choose Mark as sent to supplier.',
  ]],
  ['Approve a purchase order', '/maintenance/orders', ['maint_approver_pm', 'maint_approver_fm', 'maint_approver_gm', 'admin'], [
    'Tick Waiting for approval in Purchase Orders and open the order.',
    'Under Your decision select Approve, or Reject with a note.',
    'The order goes to the property manager, then finance, then the general manager. It needs three different people, and none of them may have raised, changed or priced it. The administrator may give all three.',
  ]],
  ['Receive goods', '/maintenance/orders', 'keepStores', [
    'Open the approved order and find Receive goods.',
    'Choose the warehouse. Enter the delivery note, what arrived and how much of it was rejected.',
    'Select Receive. Accepted parts go into stock. Whoever raised or changed the order cannot receive it, unless they are the administrator.',
    'Entered by mistake? Select Reverse beside the receipt and say why. The goods must still be in their bin and not put forward for payment.',
  ]],
  ['Ask Finance to pay a supplier', '/maintenance/orders', 'buy', [
    'Open the received order and find Payment requests.',
    'Enter the supplier\u2019s invoice number, date, amount and VAT, and select Request payment.',
    'The system allows only what has been received and not yet requested. It records the request and pays nothing.',
    'The finance manager or the administrator can withdraw an approved request until it is marked as sent to the ERP. The amount can then be requested again.',
  ]],
  ['Add a supplier', '/maintenance/suppliers', 'buy', [
    'Suppliers, then New supplier. Enter the number, name, contact and VAT number, and save.',
    'To stop using one, select Edit and clear Active.',
  ]],
  ['Add an asset and its regular service', '/maintenance/assets', 'runWork', [
    'Assets, then New asset. Enter the code, description, workshop and where it is.',
    'Open the asset. Under Preventive maintenance choose the plan, how often and the first date, then Add schedule.',
    'The work order is raised by itself on the day it falls due. Use Change beside the schedule to move the next visit and say why. The visits after it keep their dates unless you tick the box.',
  ]],
  ['Set up technicians', '/maintenance/technicians', 'runWork', [
    'Select New technician. Enter the number, the name, the workshop and the hourly rate, and save.',
    'Select Edit to change them. Clear Working here when someone has left.',
    'To let a technician sign in, an administrator first makes a login with the role Technician. Enter that username under Login.',
    'Tick Show past technicians too to see people who have left. Their old work keeps their number.',
    'If your company connects a staff list, it decides the names and who works here. Away then means that the list does not count them as active now, usually because of vacation.',
    'With a staff list, a technician\u2019s login is marked under Users when the list no longer shows them as active, because of vacation or because they left. An administrator can switch it off there. After 60 days it is switched off by itself, and comes back when they are active again.',
  ]],
]

function Task({ task: [title, to, who, steps], open }) {
  const { user } = useAuth()
  const roles = Array.isArray(who) ? who : CAN[who]
  const mine = roles.includes(user.role)
  return <details className="panel guide" open={open}>
    <summary><strong>{title}</strong>
      <span className={`pill ${mine ? 'good' : 'neutral'}`}>{mine ? 'Your login can do this' : 'Needs another login'}</span></summary>
    <div className="pad stack">
      <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>
      <p className="muted small">Who can do it: {roles.map(r => ROLE_LABELS[r]).join(', ')}.</p>
      {mine && <p><Link className="btn" to={to}>Open this screen</Link></p>}
    </div>
  </details>
}

export default function Guide({ upkeep }) {
  const { user } = useAuth()
  const outsider = upkeep && !isMaintenance(user.role) && user.role !== 'admin'
  return <div className="page">
    <header className="page-head"><div>
      <h1>{upkeep ? 'How to use Maintenance' : 'How to use Leasing'}</h1>
      <p className="muted">Select a job to see its steps.</p></div></header>
    {outsider && <div className="panel pad">
      <strong>Your login is {ROLE_LABELS[user.role]}.</strong>{' '}
      It can look at maintenance, but most of the work here needs a maintenance login.
      {' '}Ask an administrator for one.
    </div>}
    {user.role === 'admin' && START.map(task => <Task key={task[0]} task={task} />)}
    {(upkeep ? MAINTENANCE : LEASING).map(task => <Task key={task[0]} task={task} />)}
    <p className="muted small">What you save here is a real record. Work orders, vouchers and orders are cancelled, never deleted, so the history stays complete.</p>
  </div>
}

import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useCompany } from '../lib/company'
import { ROLE_LABELS, isMaintenance, useAuth } from '../lib/useAuth'

const register = name => '/registers?name=' + encodeURIComponent(name)

/**
 * The Leasing menu: a button that covers several screens opens
 * them underneath it, so the menu stays one short list.
 */
const NAV = [
  { label: 'Overview', items: [
    { to: '/', label: 'Dashboard' },
    { to: '/ageing', permission: 'viewLeasing', label: 'AR aging' },
    { to: '/leasing-dashboard', permission: 'viewLeasing', label: 'Leasing dashboard' },
    { to: '/lease-gender', permission: 'viewLeasing', label: 'Leases by gender' },
  ] },
  { to: '/properties', permission: 'viewLeasing', label: 'Property Setup' },
  { to: '/units', permission: 'viewLeasing', label: 'Unit Record Setup' },
  { to: '/tenants', permission: 'viewLeasing', label: 'Tenant Record Setup' },
  { to: '/leases', permission: 'viewLeasing', label: 'Lease / Contract Setup' },
  { label: 'View / Raise Invoices', items: [
    { to: '/invoices', permission: 'viewLeasing', label: 'View invoices' },
    { to: '/raise-invoices', permission: 'viewLeasing', label: 'Raise invoices' },
    { to: '/billing-runs', permission: 'viewLeasing', label: 'Billing runs' },
  ] },
  { to: '/inquiry', permission: 'viewLeasing', label: 'Search Leases' },
  { to: '/tenant-balance', permission: 'viewLeasing', label: 'Tenant Balance' },
  { to: register('Expired contracts'), permission: 'viewLeasing', label: 'Expired Contracts' },
  { label: 'Reminders', items: [
    { to: register('Invoice reminders'), permission: 'viewLeasing', label: 'Invoice reminders' },
    { to: register('Expiry reminders'), permission: 'viewLeasing', label: 'Expiry reminders' },
    { to: register('Balance reminders'), permission: 'viewLeasing', label: 'Balance reminders' },
  ] },
  { to: '/rates', permission: 'manageRates', label: 'Unit Rent Update' },
  { to: '/receipts', permission: 'viewLeasing', label: 'Cash Management' },
  { label: 'Residential Services', items: [
    { to: '/residents', label: 'Residents' },
    { to: '/parking', label: 'Parking status' },
    { to: '/keys', label: 'Security keys' },
    { to: '/general-parking', label: 'General parking' },
    { to: '/requests', label: 'Tenant requests' },
  ] },
  { to: register('Document manager'), permission: 'viewLeasing', label: 'Document Manager' },
  { to: '/codes', label: 'Data Code Set' },
  { label: 'Reports', items: [
    { to: '/reports', label: 'Reports' },
    { to: '/registers', permission: 'viewLeasing', label: 'Report library' },
    { to: '/exports', permission: 'exportData', label: 'CSV exports' },
  ] },
  { to: '/move-outs', label: 'Move-Out Process' },
  { to: '/company', permission: 'administerUsers', label: 'Company Setup' },
  { to: '/guide', label: 'How to' },
]

/** In the order of the work: the work itself, then the stores, then purchasing. */
const MAINTENANCE = [
  { to: '/maintenance', label: 'Overview' },
  { to: '/maintenance/work-orders', label: 'Work Orders' },
  { to: '/maintenance/schedules', label: 'Preventive Maintenance' },
  { to: '/maintenance/assets', label: 'Assets' },
  { to: '/maintenance/technicians', permission: 'runWork', label: 'Technicians' },
  { to: '/maintenance/vouchers', permission: 'viewStores', label: 'Material Vouchers' },
  { to: '/maintenance/parts', permission: 'viewStores', label: 'Parts and Stock' },
  { to: '/maintenance/rfqs', permission: 'viewPurchasing', label: 'Requests for Quotation' },
  { to: '/maintenance/orders', permission: 'viewPurchasing', label: 'Purchase Orders' },
  { to: '/maintenance/payments', permission: 'viewPurchasing', label: 'Payment Requests' },
  { to: '/maintenance/suppliers', permission: 'viewPurchasing', label: 'Suppliers' },
  { to: '/maintenance/reports', label: 'Reports' },
  { to: '/maintenance/setup', permission: 'setUpMaintenance', label: 'Maintenance Setup' },
  { to: '/maintenance/guide', label: 'How to' },
]

const flat = nav => nav.flatMap(entry => entry.items ?? [entry])
const LINKS = [...flat(NAV), ...flat(MAINTENANCE)]

/**
 * The one link that is "here". NavLink matches the path alone, and three
 * buttons share /registers, so all three would light up at once.
 */
function currentLink(pathname, search) {
  if (pathname === '/registers') {
    const here = register(new URLSearchParams(search).get('name') ?? '')
    return LINKS.some(link => link.to === here) ? here : '/registers'
  }
  // The longest match, so a work order does not light up the overview too.
  return LINKS.filter(link => link.to === pathname ||
    (link.to !== '/' && pathname.startsWith(link.to + '/')))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to
}

function NavItem({ link, current }) {
  const on = link.to === current
  return (
    <Link to={link.to} className={`nav-item ${on ? 'on' : ''}`}
          aria-current={on ? 'page' : undefined}>{link.label}</Link>
  )
}

function NavGroup({ entry, current, expanded, onToggle }) {
  const inside = entry.items.some(link => link.to === current)
  return (
    <div className="nav-group">
      <button type="button" aria-expanded={expanded}
              className={`nav-item nav-parent ${inside ? 'inside' : ''}`}
              onClick={event => { event.stopPropagation(); onToggle() }}>
        {entry.label}
      </button>
      {expanded && <div className="nav-children">
        {entry.items.map(link => <NavItem key={link.to} link={link} current={current} />)}
      </div>}
    </div>
  )
}

export default function Shell({ children }) {
  const { user, signOut, can } = useAuth()
  const company = useCompany()

  const [open, setOpen] = useState(false)
  const { pathname, search } = useLocation()
  const current = currentLink(pathname, search)
  const home = NAV.find(entry => entry.items?.some(link => link.to === current))?.label
  const [group, setGroup] = useState(home)
  // Going to a screen opens its own group and closes the last one.
  useEffect(() => setGroup(home), [home, current])
  const allowed = link => !link.permission || can(link.permission)
  const upkeep = pathname === '/maintenance' || pathname.startsWith('/maintenance/')
  const crumb = pathname.split('/')[upkeep ? 2 : 1]
  const nav = (upkeep ? MAINTENANCE : NAV)
    .map(entry => entry.items ? { ...entry, items: entry.items.filter(allowed) } : entry)
    .filter(entry => entry.items ? entry.items.length : allowed(entry))
  return (
    <div className="shell">
      <aside className={open ? "sidebar expanded" : "sidebar"}>
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">{company.mark}</span>
          <div>
            <strong>{company.name_en}</strong>
            {company.name_ar && <strong lang="ar" dir="rtl">{company.name_ar}</strong>}
            <span className="muted">{upkeep ? 'Maintenance' : 'Leasing'}</span>
          </div>
        </div>

        <button type="button" className="menu-toggle" aria-expanded={open}
                aria-controls="sections" onClick={() => setOpen(!open)}>Menu</button>
        {!isMaintenance(user.role) && <div className="module-switch">
          <Link to="/" className={upkeep ? '' : 'on'}>Leasing</Link>
          <Link to="/maintenance" className={upkeep ? 'on' : ''}>Maintenance</Link>
        </div>}
        <nav id="sections" aria-label="Sections" onClick={() => setOpen(false)}>
          {nav.map(entry => entry.items
            ? <NavGroup key={entry.label} entry={entry} current={current}
                        expanded={group === entry.label}
                        onToggle={() => setGroup(group === entry.label ? null : entry.label)} />
            : <NavItem key={entry.to} link={entry} current={current} />)}
        </nav>

        <div className="sidebar-foot">
          <div className="who">
            <strong>{user.full_name}</strong>
            <span className="muted">{ROLE_LABELS[user.role] || user.role}</span>
          </div>
          {can('administerUsers') && <NavLink className="link" to="/users" onClick={() => setOpen(false)}>Users</NavLink>}
          <NavLink className="link" to="/password" onClick={() => setOpen(false)}>Change password</NavLink>
          <button type="button" className="link" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="content">
        {/* The menu is not printed, so paper gets the name from here. */}
        <div className="print-head"><strong>{company.name_en}</strong>
          {company.name_ar && <strong lang="ar" dir="rtl">{company.name_ar}</strong>}</div>
        <div className="context-bar">
          <span>{company.name_en} / {upkeep ? 'Maintenance' : 'Leasing'}{crumb && ' / ' + crumb.replaceAll('-', ' ')}</span>
          {!['/leasing-dashboard','/inquiry','/lease-gender'].includes(pathname) && <button className="link" onClick={()=>window.print()}>Print</button>}
          <span className="local-mode">Local workspace</span>
        </div>
        {children}
      </main>
    </div>
  )
}

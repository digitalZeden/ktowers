import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Shell from './components/Shell'
import ErrorBoundary from './components/ErrorBoundary'
import { isMaintenance, useAuth } from './lib/useAuth'
import { Failure, Spinner } from './components/ui'
import SignIn from './pages/SignIn'
import ChangePassword from './pages/ChangePassword'
import Dashboard from './pages/Dashboard'
import Management from './desk/Management'
import Gender from './desk/Gender'
import Ageing from './desk/Ageing'
import Inquiry from './desk/Inquiry'
import Properties from './pages/Properties'
import Rates from './pages/Rates'
import Units from './pages/Units'
import UnitDetail from './pages/UnitDetail'
import Tenants from './pages/Tenants'
import TenantForm from './pages/TenantForm'
import Leases from './pages/Leases'
import LeaseNew from './pages/LeaseNew'
import LeaseDetail from './pages/LeaseDetail'
import Invoices from './pages/Invoices'
import InvoiceDetail from './pages/InvoiceDetail'
import Receipts from './pages/Receipts'
import RaiseInvoices from './pages/RaiseInvoices'
import TenantBalance from './pages/TenantBalance'
import BillingRuns from './pages/BillingRuns'
import MoveOuts from './pages/MoveOuts'
import MoveOutDetail from './pages/MoveOutDetail'
import Parking from './pages/Parking'
import Keys from './pages/Keys'
import Requests from './pages/Requests'
import Exports from './pages/Exports'
import { Asset, Assets, MaintHome, Schedules, Technicians, WorkOrder, WorkOrders } from './maint/Work'
import { Part, Parts, Voucher, Vouchers } from './maint/Stores'
import { Order, Orders, Payments, Rfq, Rfqs, Suppliers } from './maint/Purchasing'
import { MaintReports } from './maint/Reports'
import { MaintSetup } from './maint/Setup'

const Registers = lazy(() => import('./pages/Registers'))
const Guide = lazy(() => import('./pages/Guide'))
const Residents = lazy(() => import('./pages/Residents'))
const GeneralParking = lazy(() => import('./pages/GeneralParking'))
const CodeSets = lazy(() => import('./pages/CodeSets'))
const CompanySetup = lazy(() => import('./pages/CompanySetup'))
const Users = lazy(() => import('./pages/Users'))
const Reports = lazy(() => import('./pages/Reports'))

export default function App() {
  const { user, loading, failure, retry, can } = useAuth()
  // Called before the early returns below: a hook that runs only sometimes
  // is a hook that breaks the next render.
  const location = useLocation()

  // Until /auth/me answers we do not know whether the stored token is good,
  // and guessing either way flashes the wrong screen.
  if (loading) {
    return <div className="boot"><Spinner label="Signing you in…" /></div>
  }

  // The server did not answer. The person is still signed in, so say that and
  // do not ask for their password.
  if (!user && failure) return <div className="boot"><Failure error={failure} onRetry={retry} /></div>

  if (!user) return <SignIn />

  // An administrator set this password, so two people know it. Nothing else in
  // the app is reachable until the user picks their own.
  if (user.must_change_password) return <ChangePassword forced />

  const maintenance = <>
    <Route path="/maintenance" element={<MaintHome />} />
    <Route path="/maintenance/guide" element={<Guide upkeep />} />
    <Route path="/maintenance/work-orders" element={<WorkOrders />} />
    <Route path="/maintenance/work-orders/:id" element={<WorkOrder />} />
    <Route path="/maintenance/assets" element={<Assets />} />
    <Route path="/maintenance/assets/:id" element={<Asset />} />
    <Route path="/maintenance/schedules" element={<Schedules />} />
    <Route path="/maintenance/reports" element={<MaintReports />} />
    {can('setUpMaintenance') && <Route path="/maintenance/setup" element={<MaintSetup />} />}
    {can('runWork') && <Route path="/maintenance/technicians" element={<Technicians />} />}
    {can('viewStores') && <>
      <Route path="/maintenance/parts" element={<Parts />} />
      <Route path="/maintenance/parts/*" element={<Part />} />
      <Route path="/maintenance/vouchers" element={<Vouchers />} />
      <Route path="/maintenance/vouchers/:id" element={<Voucher />} />
    </>}
    {can('viewPurchasing') && <>
      <Route path="/maintenance/suppliers" element={<Suppliers />} />
      <Route path="/maintenance/rfqs" element={<Rfqs />} />
      <Route path="/maintenance/rfqs/:id" element={<Rfq />} />
      <Route path="/maintenance/orders" element={<Orders />} />
      <Route path="/maintenance/orders/:id" element={<Order />} />
      <Route path="/maintenance/payments" element={<Payments />} />
    </>}
  </>

  // Maintenance staff have no leasing screens at all: the API refuses them
  // tenants, leases and money, so the addresses lead back to their own home.
  if (isMaintenance(user.role)) {
    return (
      <Shell>
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<Spinner />}>
          <Routes>
            {maintenance}
            <Route path="/password" element={<ChangePassword />} />
            <Route path="*" element={<Navigate to="/maintenance" replace />} />
          </Routes>
          </Suspense>
        </ErrorBoundary>
      </Shell>
    )
  }

  return (
    <Shell>
      {/* Keyed on the path: a screen that failed clears when you leave it,
          rather than staying broken until the page is reloaded. */}
      <ErrorBoundary key={location.pathname}>
      <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/guide" element={<Guide />} />
        {can('viewLeasing') && <>
          <Route path="/leasing-dashboard" element={<Management />} />
          <Route path="/lease-gender" element={<Gender />} />
          <Route path="/ageing" element={<Ageing />} />
          <Route path="/inquiry" element={<Inquiry />} />
        </>}

        {/* Masters */}
        <Route path="/properties" element={<Properties />} />
        <Route path="/rates" element={can("manageRates") ? <Rates /> : <Navigate to="/" replace />} />
        <Route path="/units" element={<Units />} />
        <Route path="/units/:unitId" element={<UnitDetail />} />
        <Route path="/tenants" element={<Tenants />} />
        <Route path="/tenants/new" element={can("writeMasters") ? <TenantForm /> : <Navigate to="/tenants" replace />} />
        <Route path="/tenants/:ref" element={<TenantForm />} />

        {/* The contract */}
        <Route path="/leases" element={<Leases />} />
        <Route path="/leases/new" element={can("writeMasters") ? <LeaseNew /> : <Navigate to="/leases" replace />} />
        <Route path="/leases/:ref" element={<LeaseDetail />} />

        {/* Money */}
        <Route path="/invoices" element={<Invoices />} />
        <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        <Route path="/receipts" element={<Receipts />} />
        <Route path="/raise-invoices" element={<RaiseInvoices />} />
        <Route path="/tenant-balance" element={<TenantBalance />} />
        <Route path="/billing-runs" element={<BillingRuns />} />

        {/* Leaving */}
        <Route path="/move-outs" element={<MoveOuts />} />
        <Route path="/move-outs/:moveOutId" element={<MoveOutDetail />} />

        {/* Estate */}
        <Route path="/parking" element={<Parking />} />
        <Route path="/keys" element={<Keys />} />
        <Route path="/residents" element={<Residents />} />
        <Route path="/general-parking" element={<GeneralParking />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/registers" element={<Registers />} />
        <Route path="/reports" element={<Reports />} />

        {maintenance}

        {/* System */}
        <Route path="/codes" element={<CodeSets />} />
        <Route path="/password" element={<ChangePassword />} />
        <Route
          path="/exports"
          element={
            can('exportData') ? <Exports /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/users"
          element={
            can('administerUsers') ? <Users /> : <Navigate to="/" replace />
          }
        />
        <Route path="/company" element={can('administerUsers') ? <CompanySetup /> : <Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </Shell>
  )
}

function NotFound() {
  return (
    <div className="page">
      <h1>Not found</h1>
      <p className="muted">That screen does not exist.</p>
    </div>
  )
}

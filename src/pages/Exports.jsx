import { useState } from 'react'
import { request } from '../lib/api'
import { today } from '../lib/dates'
import { Notice } from '../components/ui'

const datasets = [
  ['leases', 'Lease register'], ['occupancy', 'Occupancy'],
  ['tenant-balances', 'Tenant balances'], ['ar-aging', 'Receivables by age'],
  ['invoice-balances', 'Invoice balances'], ['move-out-balances', 'Move-out balances'],
]

export default function Exports() {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  async function download(name) {
    setBusy(name)
    setError('')
    try {
      const file = await request(`/api/v1/exports/${name}`, { csv: true })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `${name}-${today()}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="page">
      <header className="page-head">
        <h1>CSV exports</h1>
        <p className="muted">Download a local copy for Accounts or another module. Keep these files private.</p>
      </header>
      <Notice kind="error">{error}</Notice>
      <section className="panel">
        {datasets.map(([key, label]) => (
          <div className="panel-head row" key={key}>
            <strong>{label}</strong>
            <button className="btn" type="button" disabled={!!busy}
                    onClick={() => download(key)} aria-label={`Download ${label}`}>
              {busy === key ? 'Preparing…' : 'Download CSV'}
            </button>
          </div>
        ))}
      </section>
    </div>
  )
}

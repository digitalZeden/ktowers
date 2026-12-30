import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './lib/useAuth'
import { CompanyProvider } from './lib/company'
import './styles.css'

// A tab left open across an update asks for files that are gone. Load the new
// ones, once: a second failure within a minute is some other fault.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('leasing.reloaded') ?? 0)
  if (Date.now() - last < 60000) return
  sessionStorage.setItem('leasing.reloaded', String(Date.now()))
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <CompanyProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </CompanyProvider>
    </BrowserRouter>
  </React.StrictMode>,
)

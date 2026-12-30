/**
 * Who is signed in, and what they are allowed to do.
 *
 * The role here decides what the UI SHOWS. It is not a security control: the
 * API checks the role on every action, which is the check that counts. Hiding
 * a button the server would refuse is courtesy; relying on the hidden button
 * would be a hole.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, getToken, setToken, setUnauthorizedHandler } from './api'
import { endsSoon, renewalDue, signedOut } from './session'

const AuthContext = createContext(null)

export const ROLES = {
  CLERK: 'leasing_clerk',
  MANAGER: 'leasing_manager',
  FINANCE: 'finance',
  ADMIN: 'admin',
  READONLY: 'readonly',
  SECURITY: 'security',
  REQUESTER: 'maint_requester',
  TECHNICIAN: 'maint_technician',
  SUPERVISOR: 'maint_supervisor',
  STOREKEEPER: 'maint_storekeeper',
  BUYER: 'maint_buyer',
  APPROVER_PM: 'maint_approver_pm',
  APPROVER_FM: 'maint_approver_fm',
  APPROVER_GM: 'maint_approver_gm',
  MAINT_MANAGER: 'maint_manager',
}

export const ROLE_LABELS = {
  leasing_clerk: 'Leasing clerk',
  leasing_manager: 'Leasing manager',
  finance: 'Finance',
  admin: 'Administrator',
  readonly: 'Read only',
  security: 'Security',
  maint_requester: 'Maintenance requester',
  maint_technician: 'Technician',
  maint_supervisor: 'Maintenance supervisor',
  maint_storekeeper: 'Storekeeper',
  maint_buyer: 'Buyer',
  maint_approver_pm: 'Purchase approver, property manager',
  maint_approver_fm: 'Purchase approver, finance manager',
  maint_approver_gm: 'Purchase approver, general manager',
  maint_manager: 'Maintenance manager',
}

export const isMaintenance = role => role.startsWith('maint_')
const MAINT = Object.values(ROLES).filter(isMaintenance)
const OFFICE = [ROLES.MANAGER, ROLES.FINANCE, ROLES.ADMIN, ROLES.READONLY]

/** Mirrors the backend's auth.py. Kept in one place so a screen never invents
 *  its own idea of who may do what. */
/** The administrator may do every step alone. Everyone else needs a second person. */
export const needsAnother = user => user.role !== ROLES.ADMIN

export const CAN = {
  raiseRequest: [ROLES.CLERK, ROLES.MANAGER, ROLES.FINANCE, ROLES.SECURITY, ROLES.ADMIN],
  viewLeasing: [ROLES.CLERK, ROLES.MANAGER, ROLES.FINANCE, ROLES.READONLY, ROLES.ADMIN],
  changeUnitStatus: [ROLES.CLERK, ROLES.MANAGER, ROLES.ADMIN],
  writeMasters: [ROLES.CLERK, ROLES.MANAGER, ROLES.ADMIN],
  approve: [ROLES.MANAGER, ROLES.ADMIN],
  bill: [ROLES.FINANCE, ROLES.MANAGER, ROLES.ADMIN],
  clearMoveOut: [ROLES.SECURITY, ROLES.MANAGER, ROLES.ADMIN],
  handOverKeys: [ROLES.CLERK, ROLES.MANAGER, ROLES.ADMIN, ROLES.SECURITY],
  manageRates: [ROLES.ADMIN, ROLES.MANAGER],
  exportData: [ROLES.ADMIN, ROLES.MANAGER, ROLES.FINANCE],
  administerUsers: [ROLES.ADMIN],
  viewStores: [...OFFICE, ...MAINT.filter(r => r !== ROLES.REQUESTER)],
  viewPurchasing: [...OFFICE, ...MAINT.filter(r => ![ROLES.REQUESTER, ROLES.TECHNICIAN].includes(r))],
  raiseWork: [ROLES.CLERK, ROLES.MANAGER, ROLES.SECURITY, ROLES.REQUESTER, ROLES.TECHNICIAN,
    ROLES.SUPERVISOR, ROLES.STOREKEEPER, ROLES.MAINT_MANAGER, ROLES.ADMIN],
  runWork: [ROLES.SUPERVISOR, ROLES.MAINT_MANAGER, ROLES.ADMIN],
  doWork: [ROLES.TECHNICIAN, ROLES.SUPERVISOR, ROLES.MAINT_MANAGER, ROLES.ADMIN],
  askMaterial: [ROLES.TECHNICIAN, ROLES.STOREKEEPER, ROLES.SUPERVISOR, ROLES.MAINT_MANAGER, ROLES.ADMIN],
  keepStores: [ROLES.STOREKEEPER, ROLES.MAINT_MANAGER, ROLES.ADMIN],
  setUpMaintenance: [ROLES.STOREKEEPER, ROLES.SUPERVISOR, ROLES.MAINT_MANAGER, ROLES.ADMIN],
  buy: [ROLES.BUYER, ROLES.MAINT_MANAGER, ROLES.ADMIN],
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [closing, setClosing] = useState(null)
  // 0: a token found on loading the page is of unknown age, so it is renewed soon.
  const renewed = useRef(0)

  const signOut = useCallback(() => {
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
  }, [])

  useEffect(() => {
    // Ask the server who we are rather than trusting what we put in local
    // storage: the token may have expired or the account may have been
    // deactivated since.
    if (!getToken()) { setLoading(false); return }
    let cancelled = false
    setLoading(true)
    setFailure(null)
    api
      .get('/api/v1/auth/me')
      .then((me) => { if (!cancelled) setUser(me) })
      .catch((err) => {
        if (cancelled) return
        if (signedOut(err)) setUser(null)
        else setFailure(err)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [attempt])

  // Someone typing a long form asks the server for nothing, so the session is kept
  // alive by their keys and clicks and not by their requests.
  const signedIn = Boolean(user)
  useEffect(() => {
    if (!signedIn) return undefined
    let active = Date.now()
    let endsAt = null
    let asking = false
    const touch = () => { active = Date.now() }
    async function check() {
      setClosing(endsSoon(Date.now(), endsAt) ? endsAt : null)
      if (asking || !renewalDue({ now: Date.now(), renewed: renewed.current, active })) return
      asking = true
      const token = getToken()
      const asked = Date.now()
      try {
        const fresh = await api.post('/api/v1/auth/renew')
        // Not if they signed out, or changed their password, in the meantime.
        if (token && token === getToken()) {
          setToken(fresh.access_token)
          renewed.current = asked
          endsAt = asked + fresh.seconds_left * 1000
        }
      } catch {
        // No answer: tried again at the next check. A 401 has already signed them out.
      } finally { asking = false }
    }
    const timer = setInterval(check, 30000)
    const events = ['keydown', 'pointerdown', 'wheel']
    events.forEach((name) => window.addEventListener(name, touch, { passive: true }))
    return () => {
      clearInterval(timer)
      events.forEach((name) => window.removeEventListener(name, touch))
      setClosing(null)
    }
  }, [signedIn])

  const signIn = useCallback(async (username, password) => {
    const result = await api.post('/api/v1/auth/login', { username, password })
    setToken(result.access_token)
    renewed.current = Date.now()
    setUser({
      username: result.username,
      full_name: result.full_name,
      role: result.role,
      must_change_password: result.must_change_password,
      is_active: true,
    })
    return result
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      failure,
      retry: () => setAttempt((n) => n + 1),
      signIn,
      signOut,
      refresh: () => api.get('/api/v1/auth/me').then(setUser).catch(() => {}),
      can: (what) => Boolean(user) && (CAN[what] || []).includes(user.role),
    }),
    [user, loading, failure, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>
    {closing && <div className="notice error no-print" role="alert" style={{ position: 'sticky', top: 0, zIndex: 50 }}>
      You will be signed out at {new Date(closing).toLocaleTimeString('en-GB', { timeStyle: 'short' })}. Save your
      work, then sign out and sign in again.</div>}
    {children}
  </AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

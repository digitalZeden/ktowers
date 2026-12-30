import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from './api'

const Company = createContext(null)

/** The name of the company that uses this installation. It is set under Company Setup. */
export function CompanyProvider({ children }) {
  const [company, setCompany] = useState({ name_en: 'Leasing and Maintenance', mark: '' })
  const reload = useCallback(() => api.get('/api/v1/company').then(setCompany, () => {}), [])
  useEffect(() => { reload() }, [reload])
  useEffect(() => { document.title = company.name_en }, [company])
  return <Company.Provider value={{ ...company, reload }}>{children}</Company.Provider>
}

export const useCompany = () => useContext(Company)

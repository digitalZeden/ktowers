import {useAuth} from '../lib/useAuth'
import { Link } from 'react-router-dom'

export default function ReportLinks({names}) {
  const {can} = useAuth()
  if (!can('viewLeasing')) return null
  return <nav className="quick-links no-print">
    {names.map(name=><Link key={name} to={'/registers?name='+encodeURIComponent(name)}>{name}</Link>)}
  </nav>
}

import { Icon } from './icons'

const RIYADH = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', day: '2-digit', month: 'short', year: 'numeric' })
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' })
export const longDate = value => value ? RIYADH.format(new Date(value)) : '—'
export const clock = value => `${longDate(value)} ${CLOCK.format(new Date(value))}`
export const monthName = value => new Date(value + '-15').toLocaleString('en-GB', { month: 'short' })

export const whole = value => Math.round(Number(value || 0)).toLocaleString('en-US')
export const share = value => (Number.isFinite(value) ? value : 0).toFixed(1) + '%'
export const short = value => {
  const n = Number(value || 0)
  return Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.abs(n) >= 1e3 ? Math.round(n / 1e3) + 'K' : whole(n)
}

export const BANDS = [
  ['days_30', '30 Days', '0 to 30 days'], ['days_60', '60 Days', '31 to 91 days'], ['days_90', '90 Days', '92 to 182 days'],
  ['days_180', '180 Days', '183 to 363 days'], ['year', '1 Year +', '364 days or more'],
]
export const bandColour = key => `var(--${key.replace('_', '-')})`

/** A ring. Its figures are always written beside it, so colour is never the only key. */
export function Donut({ label, centre, caption, slices, size = 128 }) {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0)
  let start = 0
  return <div className="ld-donut" style={{ width: size, height: size }}>
    <svg viewBox="0 0 42 42" role="img" aria-label={label}>
      <circle className="ld-track" cx="21" cy="21" r="15.9155" />
      {total > 0 && slices.filter(s => s.value > 0).map(s => {
        const part = 100 * s.value / total
        const ring = <circle key={s.name} cx="21" cy="21" r="15.9155" stroke={s.colour} strokeDasharray={`${part} ${100 - part}`}
          strokeDashoffset={-start} transform="rotate(-90 21 21)"><title>{`${s.name}: ${share(part)}`}</title></circle>
        start += part
        return ring
      })}
    </svg>
    <div className="ld-centre"><strong>{centre}</strong><span>{caption}</span></div>
  </div>
}

export function Legend({ slices, format = whole }) {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0)
  return <ul className="ld-legend">{slices.map(s => <li key={s.name} title={s.hint}>
    <span><i style={{ background: s.colour }} aria-hidden="true" />{s.name}</span>
    <b>{format(s.value)}</b><small>{share(100 * Math.max(0, s.value) / total)}</small></li>)}</ul>
}

export function Card({ title, icon, note, side, flush, children }) {
  return <section className="ld-card">
    <header><h2><Icon name={icon} />{title}</h2>{side && <div className="ld-side">{side}</div>}</header>
    {note && <p className="ld-note">{note}</p>}
    {flush ? children : <div className="ld-body">{children}</div>}
  </section>
}

export function Meter({ value, label }) {
  return <div className="ld-meter" role="img" aria-label={label}><i style={{ width: `${Math.max(2, Math.min(100, Number(value) || 0))}%` }} /></div>
}

export function Scope({ scope, setScope }) {
  return <div className="ld-seg" role="group" aria-label="Leases counted">
    {[['active', 'Active'], ['all', 'All']].map(([key, label]) => <button key={key} type="button"
      aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>)}
  </div>
}

/** The day the figures are for. */
export function Source({ d }) {
  return <>As of {longDate(d.as_of)}</>
}

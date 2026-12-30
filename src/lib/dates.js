const calendar = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

const riyadh = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' })

/** Today's date in Riyadh, whatever the clock of this computer is set to. */
export const today = () => riyadh.format(new Date())

export function hijri(value) {
  if (!value) return ''
  const day = new Date(value)
  return Number.isNaN(day.getTime()) ? '' : calendar.format(day)
}

export function bothDates(value) {
  return value ? `${value} · ${hijri(value)}` : ''
}

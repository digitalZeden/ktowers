// Keep sold units outside rental stock. Do all area addition in hundredths of m².
export function totals(rows) {
  const result = { O: 0, V: 0, M: 0, B: 0, P: 0, F: 0, S: 0, stock: 0, area: 0, letArea: 0, freeArea: 0, missing: 0 }
  for (const row of rows) {
    const { status, units } = row
    result[status] = (result[status] || 0) + units
    if (status === 'S') continue
    const area = Math.round(Number(row.area) * 100)
    result.stock += units
    result.area += area
    result.missing += row.missing_area
    if (status === 'O') result.letArea += area
    if (status === 'V') result.freeArea += area
  }
  return result
}

export function groups(rows, key) {
  const byKey = new Map()
  for (const row of rows) {
    const id = key(row)
    if (!byKey.has(id)) byKey.set(id, [])
    byKey.get(id).push(row)
  }
  return Array.from(byKey.values())
}

export const placeKey = row => JSON.stringify([row.property_id, row.location_code])

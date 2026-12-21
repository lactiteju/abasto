export function formatKm(km: number | null) {
  return km === null ? '—' : `${km.toFixed(1)} km`
}

export function formatMinutes(minutes: number | null) {
  if (minutes === null) return '—'
  const total = Math.round(minutes)
  if (total < 60) return `${total} min`
  const rest = total % 60
  return `${Math.floor(total / 60)} h${rest ? ` ${rest} min` : ''}`
}

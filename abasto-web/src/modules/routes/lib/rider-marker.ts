/** A rider drawn on the map: car icon in a color pill with initials and the age of the fix. */
export type RiderMarker = {
  id: string
  latitude: number
  longitude: number
  /** Text of the pill. */
  initials: string
  /** Rider/run color. */
  color: string
  /** Compass degrees, or null when unknown. */
  heading: number | null
  /** The last fix is old: drawn gray with a warning. */
  stale: boolean
  /** «hace 2 min». */
  age: string
  /** Accessible name. */
  label: string
}

const svgNs = 'http://www.w3.org/2000/svg'

/** Lucide `Car` paths, drawn inline so the marker is a plain DOM node. */
function carIcon() {
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of [
    'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2',
    'M9 17h6',
  ]) {
    const path = document.createElementNS(svgNs, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  for (const cx of ['7', '17']) {
    const circle = document.createElementNS(svgNs, 'circle')
    circle.setAttribute('cx', cx)
    circle.setAttribute('cy', '17')
    circle.setAttribute('r', '2')
    svg.append(circle)
  }
  return svg
}

const STALE_COLOR = '#8f7f85'

/** DOM node of the marker; the pill is centered on the position, the age label sits below. */
export function riderMarkerElement(rider: RiderMarker) {
  const root = document.createElement('div')
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', rider.label)
  root.dataset.rider = rider.id
  root.className = 'relative flex flex-col items-center'
  root.style.zIndex = '3'

  const pill = document.createElement('div')
  pill.className =
    'relative flex h-8 items-center gap-1 rounded-full border-2 border-white px-2 text-xs font-bold text-white shadow-lg'
  pill.style.backgroundColor = rider.stale ? STALE_COLOR : rider.color
  if (rider.stale) pill.style.opacity = '0.85'
  pill.append(carIcon())
  const initials = document.createElement('span')
  initials.textContent = rider.initials
  pill.append(initials)

  if (rider.heading !== null) {
    const arrow = document.createElement('div')
    arrow.dataset.heading = String(rider.heading)
    arrow.className = 'pointer-events-none absolute inset-0'
    arrow.style.transform = `rotate(${rider.heading}deg)`
    const tip = document.createElement('div')
    tip.className = 'absolute left-1/2 -top-[9px] -translate-x-1/2'
    tip.style.borderLeft = '5px solid transparent'
    tip.style.borderRight = '5px solid transparent'
    tip.style.borderBottom = `8px solid ${rider.stale ? STALE_COLOR : rider.color}`
    arrow.append(tip)
    pill.append(arrow)
  }
  if (rider.stale) {
    const warning = document.createElement('span')
    warning.textContent = '!'
    warning.className =
      'absolute -right-2 -top-2 flex size-4 items-center justify-center rounded-full bg-[#b45309] text-[10px] font-bold text-white'
    pill.append(warning)
  }

  const age = document.createElement('span')
  age.textContent = rider.age
  age.className = `absolute top-full mt-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-semibold shadow ${
    rider.stale ? 'bg-[#fff0d1] text-[#7d5a14]' : 'bg-white text-[#3b2a31]'
  }`
  root.append(pill, age)
  return root
}

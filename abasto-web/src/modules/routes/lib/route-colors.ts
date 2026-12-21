/**
 * Fixed palette for route lines. Each color keeps contrast against the map
 * tiles and the white casing, and the swatches stay distinguishable.
 */
export const ROUTE_COLORS = [
  { value: '#5b2a86', name: 'Ciruela' },
  { value: '#c81d4e', name: 'Frambuesa' },
  { value: '#0b6e8a', name: 'Azul petróleo' },
  { value: '#c2570c', name: 'Naranja' },
  { value: '#2f7d32', name: 'Verde' },
  { value: '#1d4ed8', name: 'Azul' },
  { value: '#a1356b', name: 'Magenta' },
  { value: '#7a5a12', name: 'Ocre' },
] as const

export const ROUTE_COLOR_VALUES = ROUTE_COLORS.map(
  ({ value }) => value,
) as unknown as readonly [string, ...string[]]

export const DEFAULT_ROUTE_COLOR = ROUTE_COLORS[0].value

export function isRouteColor(color: string) {
  return ROUTE_COLORS.some(({ value }) => value === color)
}

export function routeColorName(color: string) {
  return ROUTE_COLORS.find(({ value }) => value === color)?.name ?? color
}

/**
 * The palette color to suggest for a new route: the first one no route uses;
 * when all are taken, the least used (palette order breaks ties).
 */
export function nextRouteColor(used: ReadonlyArray<string>) {
  const counts = new Map<string, number>()
  used.forEach((color) => counts.set(color, (counts.get(color) ?? 0) + 1))
  let best: string = ROUTE_COLORS[0].value
  let bestCount = Infinity
  for (const { value } of ROUTE_COLORS) {
    const count = counts.get(value) ?? 0
    if (count < bestCount) {
      best = value
      bestCount = count
    }
  }
  return best
}

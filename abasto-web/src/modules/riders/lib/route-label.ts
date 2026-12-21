/** "Ruta Norte" for a route named "Norte"; a name already starting with "Ruta" is kept as is. */
export function routeLabel(name: string): string {
  const trimmed = name.trim()
  return /^ruta\b/i.test(trimmed) ? trimmed : `Ruta ${trimmed}`
}

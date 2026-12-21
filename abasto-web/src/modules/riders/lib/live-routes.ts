/** Pure view helpers of the «En ruta ahora» map in Repartos. */
import type { LiveRoute } from '#/modules/riders/services/rider-live'

const DONE_COLOR = '#2f6b5a'

type Outing = Pick<LiveRoute, 'route'>

/** «2 de 5»: route points visited over all of them; null without a route. */
export function visitProgress(outing: Outing) {
  if (!outing.route) return null
  const { points } = outing.route
  return `${points.filter(({ visited }) => visited).length} de ${points.length}`
}

/** Numbered pins of one route: green once visited, the route color otherwise. */
export function routePins(outing: Outing) {
  const { route } = outing
  if (!route) return []
  return route.points.map((point, index) => ({
    latitude: point.latitude,
    longitude: point.longitude,
    label: `Punto ${index + 1}: ${point.label}${point.visited ? ' (visitado)' : ''}`,
    text: String(index + 1),
    color: point.visited ? DONE_COLOR : route.color,
  }))
}

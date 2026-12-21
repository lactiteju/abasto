/** Pure data for drawing several route paths on one map. */

type Coordinates = ReadonlyArray<ReadonlyArray<number>>

export type MapPath = {
  /** Route id: keys the map source and layers of this path. */
  id: string
  color: string
  /** GeoJSON LineString coordinates ([lng, lat]); null draws nothing. */
  path: Coordinates | null
  selected: boolean
  /** The path no longer matches the points (selected route being edited). */
  stale: boolean
}

export type OtherRoute = { id: string; color: string; path: Coordinates | null }

export const pathSourceId = (id: string) => `route-path:${id}`
export const pathLineId = (id: string) => `${pathSourceId(id)}:line`
export const pathCasingId = (id: string) => `${pathSourceId(id)}:casing`

/** Selected route key when the map is not given a route id. */
export const SELECTED_PATH_ID = 'selected'

/**
 * Paths to draw: the other routes first, the selected one last (so it can sit
 * on top). A route id given twice is drawn once, as the selected one.
 */
export function buildMapPaths(input: {
  selectedId?: string
  color: string
  path: Coordinates | null
  stale?: boolean
  others?: ReadonlyArray<OtherRoute>
}): Array<MapPath> {
  const selectedId = input.selectedId ?? SELECTED_PATH_ID
  const others = (input.others ?? [])
    .filter(({ id }) => id !== selectedId)
    .map(({ id, color, path }): MapPath => ({
      id,
      color,
      path,
      selected: false,
      stale: false,
    }))
  return [
    ...others,
    {
      id: selectedId,
      color: input.color,
      path: input.path,
      selected: true,
      stale: input.stale ?? false,
    },
  ]
}

/** Which path sources to create, update or remove, given the ones on the map. */
export function diffPathIds(
  existing: Iterable<string>,
  next: ReadonlyArray<Pick<MapPath, 'id'>>,
) {
  const have = new Set(existing)
  const want = new Set(next.map(({ id }) => id))
  return {
    add: [...want].filter((id) => !have.has(id)),
    update: [...want].filter((id) => have.has(id)),
    remove: [...have].filter((id) => !want.has(id)),
  }
}

/** Paint of one path: the selected one is thicker, opaque and cased. */
export function pathPaint(path: Pick<MapPath, 'selected' | 'stale'>) {
  if (!path.selected)
    return { width: 3, opacity: 0.5, casingWidth: 0, casingOpacity: 0 }
  return {
    width: 5,
    opacity: path.stale ? 0.35 : 0.9,
    casingWidth: 9,
    casingOpacity: path.stale ? 0.5 : 1,
  }
}

/** Every [lng, lat] the map should fit: warehouse, points and all paths. */
export function fitCoordinates(input: {
  origin: { latitude: number; longitude: number } | null
  points: ReadonlyArray<{ latitude: number; longitude: number }>
  paths: ReadonlyArray<Pick<MapPath, 'path'>>
}): Array<[number, number]> {
  const coordinates: Array<[number, number]> = []
  if (input.origin)
    coordinates.push([input.origin.longitude, input.origin.latitude])
  input.points.forEach((point) =>
    coordinates.push([point.longitude, point.latitude]),
  )
  input.paths.forEach(({ path }) =>
    path?.forEach(([lng, lat]) => coordinates.push([lng, lat])),
  )
  return coordinates
}

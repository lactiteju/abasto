export type DraftPoint = {
  /** Stable identity for React keys and map markers; not persisted. */
  key: string
  latitude: number
  longitude: number
  label: string
}

type SavedPoint = { latitude: number; longitude: number; label: string }

let counter = 0
const nextKey = () => `p${++counter}`

export function draftFromPoints(points: ReadonlyArray<SavedPoint>) {
  return points.map((point): DraftPoint => ({
    key: nextKey(),
    latitude: point.latitude,
    longitude: point.longitude,
    label: point.label,
  }))
}

export function addPoint(
  draft: ReadonlyArray<DraftPoint>,
  latitude: number,
  longitude: number,
): Array<DraftPoint> {
  return [...draft, { key: nextKey(), latitude, longitude, label: '' }]
}

export function removePoint(draft: ReadonlyArray<DraftPoint>, index: number) {
  return draft.filter((_, i) => i !== index)
}

/** Moves the point at `from` to position `to`; out-of-range moves change nothing. */
export function reorderPoint(
  draft: ReadonlyArray<DraftPoint>,
  from: number,
  to: number,
): Array<DraftPoint> {
  if (from === to || !draft[from] || to < 0 || to >= draft.length)
    return [...draft]
  const next = [...draft]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

export function relabelPoint(
  draft: ReadonlyArray<DraftPoint>,
  index: number,
  label: string,
) {
  return draft.map((point, i) => (i === index ? { ...point, label } : point))
}

export function relocatePoint(
  draft: ReadonlyArray<DraftPoint>,
  index: number,
  latitude: number,
  longitude: number,
) {
  return draft.map((point, i) =>
    i === index ? { ...point, latitude, longitude } : point,
  )
}

/** Whether the draft differs from what is stored (order, coordinates or labels). */
export function isDirty(
  saved: ReadonlyArray<SavedPoint>,
  draft: ReadonlyArray<DraftPoint>,
) {
  return (
    saved.length !== draft.length ||
    saved.some((point, i) => {
      const other = draft[i]
      return (
        point.latitude !== other.latitude ||
        point.longitude !== other.longitude ||
        point.label.trim() !== other.label.trim()
      )
    })
  )
}

export function toSaveInput(draft: ReadonlyArray<DraftPoint>) {
  return draft.map(({ latitude, longitude, label }) => ({
    latitude,
    longitude,
    label: label.trim(),
  }))
}

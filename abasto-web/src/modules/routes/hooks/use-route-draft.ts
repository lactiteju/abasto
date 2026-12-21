import { useState } from 'react'

import { draftFromPoints, isDirty } from '#/modules/routes/lib/route-draft'
import type { DraftPoint } from '#/modules/routes/lib/route-draft'

type DraftSource = {
  id: string
  updatedAt: Date | string
  points: ReadonlyArray<{ latitude: number; longitude: number; label: string }>
}

/**
 * Local edits of the selected route's points. The draft restarts from the
 * stored points when another route is selected or the stored one changes
 * (after saving or optimizing); no route means an empty draft.
 */
export function useRouteDraft(route: DraftSource | undefined) {
  const identity = route ? `${route.id}:${String(route.updatedAt)}` : ''
  const [state, setState] = useState(() => ({
    identity,
    draft: draftFromPoints(route?.points ?? []),
  }))
  let current = state
  if (state.identity !== identity) {
    current = { identity, draft: draftFromPoints(route?.points ?? []) }
    setState(current)
  }
  const setDraft = (
    update: (draft: ReadonlyArray<DraftPoint>) => DraftPoint[],
  ) => setState((previous) => ({ ...previous, draft: update(previous.draft) }))
  return {
    draft: current.draft,
    setDraft,
    dirty: route ? isDirty(route.points, current.draft) : false,
  }
}

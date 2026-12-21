import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { unwrap } from '#/lib/boundary'
import {
  livePositionsFn,
  liveRoutesFn,
} from '#/modules/riders/server/rider-live'

/** Polling period of the live views; TanStack pauses it while the tab is hidden. */
export const livePollMs = 15_000

export const liveRefetch = {
  refetchInterval: livePollMs,
  refetchIntervalInBackground: false,
} as const

/** Latest position of the riders, refreshed every 15 s while the tab is visible. */
export function useLivePositions(
  warehouseId: string,
  riderIds: ReadonlyArray<string>,
) {
  const key = [...riderIds].sort()
  return useQuery({
    queryKey: ['rider-live-positions', warehouseId, key],
    enabled: key.length > 0,
    ...liveRefetch,
    queryFn: async () =>
      unwrap(await livePositionsFn({ data: { warehouseId, riderIds: key } })),
  })
}

/** Riders on a normal route with their route, refreshed like the positions. */
export function useLiveRoutes(warehouseId: string) {
  return useQuery({
    queryKey: ['rider-live-routes', warehouseId],
    ...liveRefetch,
    queryFn: async () => unwrap(await liveRoutesFn({ data: { warehouseId } })),
  })
}

/** A clock that ticks, so «hace N min» labels keep counting between polls. */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}

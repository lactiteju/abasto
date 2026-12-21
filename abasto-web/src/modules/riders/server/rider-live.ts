import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  getLivePositions,
  listLiveRoutes,
} from '#/modules/riders/services/rider-live'

const positionsInput = z.object({
  warehouseId: z.string(),
  riderIds: z.array(z.string()),
})

const routesInput = z.object({ warehouseId: z.string() })

/** Latest GPS fix of each given rider, for the live map. */
export const livePositionsFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getLivePositions(actor, parseInput(positionsInput, data)),
    ),
  )

/** Riders out on a normal route with their route and visited points. */
export const liveRoutesFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listLiveRoutes(actor, parseInput(routesInput, data)),
    ),
  )

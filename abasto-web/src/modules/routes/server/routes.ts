import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { z } from 'zod'
import { getRoutesOverview } from '#/modules/routes/server/routes-overview'
import {
  createRouteInput,
  routeIdInput,
  savePointsInput,
  setRouteActiveInput,
  updateRouteInput,
  warehouseLocationInput,
  warehouseRoutesInput,
} from '#/modules/routes/lib/route-inputs'
import { setWarehouseLocation } from '#/modules/warehouses/services/warehouse-location'
import {
  optimizeRoute,
  recomputeInOrder,
} from '#/modules/routes/services/route-planning'
import {
  createRoute,
  getRoute,
  listRoutes,
  saveRoutePoints,
  setRouteActive,
  updateRoute,
} from '#/modules/routes/services/routes'

export const listRoutesFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listRoutes(actor, parseInput(warehouseRoutesInput, data)),
    ),
  )

export const getRouteFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => getRoute(actor, parseInput(routeIdInput, data))),
  )

export const createRouteFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      createRoute(actor, parseInput(createRouteInput, data)),
    ),
  )

export const updateRouteFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      updateRoute(actor, parseInput(updateRouteInput, data)),
    ),
  )

export const setRouteActiveFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setRouteActive(actor, parseInput(setRouteActiveInput, data)),
    ),
  )

export const saveRoutePointsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      saveRoutePoints(actor, parseInput(savePointsInput, data)),
    ),
  )

export const optimizeRouteFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      optimizeRoute(actor, parseInput(routeIdInput, data)),
    ),
  )

export const recomputeRouteFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      recomputeInOrder(actor, parseInput(routeIdInput, data)),
    ),
  )

const overviewInput = z.object({
  warehouseId: z.string().min(1),
})

export const routesOverviewFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getRoutesOverview(actor, parseInput(overviewInput, data)),
    ),
  )

export const setWarehouseLocationFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setWarehouseLocation(actor, parseInput(warehouseLocationInput, data)),
    ),
  )

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { getEntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { warehouseRequest } from '#/modules/warehouses/server/active-warehouse-cookie'

const overviewInput = z.object({ warehouseId: z.string().optional() })

export const entregasOverviewFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { warehouseId } = parseInput(overviewInput, data)
      const request = warehouseRequest(warehouseId)
      const overview = await getEntregasOverview(actor, {
        warehouseId,
        cookieId: request.cookieId,
      })
      request.remember(overview.selectedId)
      return overview
    }),
  )

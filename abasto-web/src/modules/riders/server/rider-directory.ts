import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  overviewInput,
  riderFileInput,
} from '#/modules/riders/lib/rider-inputs'
import {
  getRiderDirectory,
  getRiderFile,
} from '#/modules/riders/services/rider-directory'
import { warehouseRequest } from '#/modules/warehouses/server/active-warehouse-cookie'

export const riderDirectoryFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { warehouseId } = parseInput(overviewInput, data)
      const request = warehouseRequest(warehouseId)
      const directory = await getRiderDirectory(
        actor,
        warehouseId,
        request.cookieId,
      )
      request.remember(directory.selectedId)
      return directory
    }),
  )

export const riderFileFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getRiderFile(actor, parseInput(riderFileInput, data).riderId),
    ),
  )

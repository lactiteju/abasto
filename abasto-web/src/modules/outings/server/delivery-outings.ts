import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { listDeliveryOutings } from '#/modules/outings/services/delivery-outings'

const outingsInput = z.object({ warehouseId: z.string() })

export const deliveryOutingsFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listDeliveryOutings(actor, parseInput(outingsInput, data)),
    ),
  )

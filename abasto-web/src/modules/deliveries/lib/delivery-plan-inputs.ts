import { z } from 'zod'

const id = z.string().min(1)

export const deliveryPlanInput = z.object({
  warehouseId: id,
  /** Delivery day, YYYY-MM-DD. */
  date: z.string(),
})

export const proposePlanInput = deliveryPlanInput.extend({
  riderIds: z.array(id),
})

export const moveStopInput = z.object({ stopId: id, toRunId: id })

export const reorderRunInput = z.object({
  runId: id,
  stopIds: z.array(id),
})

export const confirmPlanInput = z.object({
  planId: id,
  extraLoads: z
    .array(
      z.object({
        runId: id,
        routeId: id.nullable().optional(),
        lines: z.array(
          z.object({
            productId: id,
            boxes: z.number().optional(),
            units: z.number().optional(),
          }),
        ),
      }),
    )
    .optional(),
})

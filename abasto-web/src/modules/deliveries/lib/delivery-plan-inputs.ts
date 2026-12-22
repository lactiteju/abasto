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

const markId = z.string().min(1).max(100)
const markedAt = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .nullish()

export const markStopDeliveredInput = z.object({
  stopId: id,
  markId,
  cashReportedCents: z.number().int().min(0).nullish(),
  markedAt,
})

export const markStopFailedInput = z.object({
  stopId: id,
  markId,
  reason: z.enum(['No estaba', 'No quiso', 'Dirección no encontrada', 'Otro']),
  note: z.string().max(200).nullish(),
  action: z.enum(['Reprogramar', 'Cancelar']).optional(),
  markedAt,
})

export const settleStopsInput = z.object({ planId: id })

export const orderReadyInput = z.object({ orderId: id, ready: z.boolean() })

export const assignOrdersInput = deliveryPlanInput.extend({
  riderId: id,
  orderIds: z.array(id).min(1),
})

const orderBatchInput = z.object({ warehouseId: id, orderIds: z.array(id) })

export const ordersReadyInput = orderBatchInput.extend({ ready: z.boolean() })

export const moveOrdersInput = orderBatchInput.extend({
  /** New delivery day, YYYY-MM-DD. */
  date: z.string(),
})

export const unassignOrderInput = z.object({ orderId: id })

export const warehouseInput = z.object({ warehouseId: id })

export const settleRiderInput = z.object({ warehouseId: id, riderId: id })

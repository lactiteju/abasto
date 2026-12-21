import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  assignRiderInput,
  counterDeliveriesInput,
  deliveryCutoffInput,
  deliveryEnabledInput,
  deliveryOrderInput,
  warehouseDeliveryInput,
} from '#/modules/deliveries/lib/delivery-inputs'
import type { CounterDeliveriesData } from '#/modules/deliveries/lib/delivery-inputs'
import {
  assignRider,
  cancelDelivery,
  getCounterDeliveries,
  markDelivered,
  markOnTheWay,
} from '#/modules/deliveries/services/deliveries'
import {
  getDeliveryAdmin,
  setDeliveryCutoff,
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'

/** Owner: the flag with each warehouse's coordinates and rings. */
export const deliveryAdminFn = createServerFn({ method: 'GET' }).handler(() =>
  runWithActor((actor) => getDeliveryAdmin(actor)),
)

export const setDeliveryEnabledFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { enabled } = parseInput(deliveryEnabledInput, data)
      await setDeliveryEnabled(actor, enabled)
      return { enabled }
    }),
  )

export const setDeliveryCutoffFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { cutoff } = parseInput(deliveryCutoffInput, data)
      await setDeliveryCutoff(actor, cutoff)
      return { cutoff }
    }),
  )

export const setWarehouseDeliveryFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const input = parseInput(warehouseDeliveryInput, data)
      await setWarehouseDelivery(actor, input)
      return { warehouseId: input.warehouseId }
    }),
  )

/** Open deliveries of a warehouse; null while the flag is off. */
export const counterDeliveriesFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor): Promise<CounterDeliveriesData | null> => {
      const { warehouseId } = parseInput(counterDeliveriesInput, data)
      const result = await getCounterDeliveries(actor, warehouseId)
      if (!result) return null
      return {
        riders: result.riders,
        deliveries: result.deliveries.map((row) => ({
          orderId: row.orderId,
          customerName: row.customerName,
          totalCents: row.totalCents,
          feeCents: row.feeCents,
          cashTenderedCents: row.cashTenderedCents,
          status: row.status,
          address: row.address,
          references: row.references,
          phone: row.phone,
          distanceKm: row.distanceKm,
          riderId: row.riderId,
          riderName: row.riderName,
          createdAt: row.createdAt.toISOString(),
          deliveryDate: row.deliveryDate,
        })),
      }
    }),
  )

export const assignRiderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const input = parseInput(assignRiderInput, data)
      await assignRider(actor, input)
      return input
    }),
  )

export const markOnTheWayFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { orderId } = parseInput(deliveryOrderInput, data)
      await markOnTheWay(actor, orderId)
      return { orderId }
    }),
  )

export const markDeliveredFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { orderId } = parseInput(deliveryOrderInput, data)
      await markDelivered(actor, orderId)
      return { orderId }
    }),
  )

export const cancelDeliveryFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { orderId } = parseInput(deliveryOrderInput, data)
      await cancelDelivery(actor, orderId)
      return { orderId }
    }),
  )

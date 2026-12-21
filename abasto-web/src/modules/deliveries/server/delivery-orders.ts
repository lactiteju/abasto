import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  assignOrdersInput,
  deliveryPlanInput,
  orderReadyInput,
  settleRiderInput,
  unassignOrderInput,
  warehouseInput,
} from '#/modules/deliveries/lib/delivery-plan-inputs'
import {
  assignOrdersToRider,
  unassignOrder,
} from '#/modules/deliveries/services/delivery-assignment'
import {
  listDeliveryOrders,
  listUnsettledDeliveries,
} from '#/modules/deliveries/services/delivery-orders'
import { setDeliveryReady } from '#/modules/deliveries/services/delivery-ready'
import { settleRiderDeliveries } from '#/modules/deliveries/services/stop-marks'

/** The day's delivery orders with their stage, for the Pedidos tab. */
export const deliveryOrdersFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listDeliveryOrders(actor, parseInput(deliveryPlanInput, data)),
    ),
  )

export const setOrderReadyFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setDeliveryReady(actor, parseInput(orderReadyInput, data)),
    ),
  )

export const assignOrdersFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      assignOrdersToRider(actor, parseInput(assignOrdersInput, data)),
    ),
  )

export const unassignOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      unassignOrder(actor, parseInput(unassignOrderInput, data)),
    ),
  )

export const unsettledDeliveriesFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listUnsettledDeliveries(actor, parseInput(warehouseInput, data)),
    ),
  )

export const settleRiderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      settleRiderDeliveries(actor, parseInput(settleRiderInput, data)),
    ),
  )

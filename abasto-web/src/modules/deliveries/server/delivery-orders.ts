import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  assignOrdersInput,
  deliveryPlanInput,
  moveOrdersInput,
  orderReadyInput,
  ordersReadyInput,
  settleRiderInput,
  unassignOrderInput,
  warehouseInput,
} from '#/modules/deliveries/lib/delivery-plan-inputs'
import {
  assignOrdersToRider,
  unassignOrder,
} from '#/modules/deliveries/services/delivery-assignment'
import { listDeliveryDays } from '#/modules/deliveries/services/delivery-days'
import {
  listDeliveryOrders,
  listUnsettledDeliveries,
} from '#/modules/deliveries/services/delivery-orders'
import {
  setDeliveryReady,
  setOrdersReady,
} from '#/modules/deliveries/services/delivery-ready'
import { moveOrdersToDay } from '#/modules/deliveries/services/delivery-reschedule'
import { settleRiderDeliveries } from '#/modules/deliveries/services/stop-marks'

/** The day's delivery orders with their stage, for the Pedidos tab. */
export const deliveryOrdersFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listDeliveryOrders(actor, parseInput(deliveryPlanInput, data)),
    ),
  )

/** Days with open delivery orders, for the day chips. */
export const deliveryDaysFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listDeliveryDays(actor, parseInput(warehouseInput, data)),
    ),
  )

export const setOrdersReadyFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setOrdersReady(actor, parseInput(ordersReadyInput, data)),
    ),
  )

export const moveOrdersFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      moveOrdersToDay(actor, parseInput(moveOrdersInput, data)),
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

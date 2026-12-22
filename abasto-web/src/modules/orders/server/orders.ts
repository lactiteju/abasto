import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  cancelOrder,
  pickupOrder,
} from '#/modules/orders/services/order-actions'
import {
  addToReservedOrder,
  editReservedOrder,
} from '#/modules/orders/services/order-edit'
import { reopenSale } from '#/modules/orders/services/reopen-sale'
import { getOrder } from '#/modules/orders/services/order-reads'
import { createOrder } from '#/modules/orders/services/orders'
import {
  getReservationHours,
  setReservationHours,
} from '#/modules/orders/services/reservation-settings'
import {
  addToOrderInput,
  createOrderInput,
  editOrderInput,
  orderIdInput,
  pickupOrderInput,
  reservationHoursInput,
} from '#/modules/orders/server/order-inputs'

export const orderDetailFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getOrder(actor, parseInput(orderIdInput, data).orderId),
    ),
  )

export const createOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      createOrder(actor, parseInput(createOrderInput, data)),
    ),
  )

export const addToOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      addToReservedOrder(actor, parseInput(addToOrderInput, data)),
    ),
  )

export const editOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      editReservedOrder(actor, parseInput(editOrderInput, data)),
    ),
  )

/** Pickup settles the payment (cash); without one the service refuses. */
export const pickupOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => {
      const { orderId, payment, confirmExpired } = parseInput(
        pickupOrderInput,
        data,
      )
      return pickupOrder(actor, orderId, payment, { confirmExpired })
    }),
  )

export const cancelOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      cancelOrder(actor, parseInput(orderIdInput, data).orderId),
    ),
  )

export const reopenSaleFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      reopenSale(actor, parseInput(orderIdInput, data).orderId),
    ),
  )

export const getReservationHoursFn = createServerFn({ method: 'GET' }).handler(
  () => runWithActor((actor) => getReservationHours(actor)),
)

export const setReservationHoursFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { hours } = parseInput(reservationHoursInput, data)
      await setReservationHours(actor, hours)
      return { hours }
    }),
  )

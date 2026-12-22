import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { runAction } from '#/hooks/use-action-runner'
import type { ActionOptions } from '#/hooks/use-action-runner'
import { unwrap } from '#/lib/boundary'
import type { Result } from '#/lib/boundary'
import { formatPlanDate } from '#/modules/deliveries/lib/plan-view'
import type {
  StopFailAction,
  StopFailReason,
} from '#/modules/deliveries/lib/stop-marks'
import {
  assignOrdersFn,
  deliveryDaysFn,
  deliveryOrdersFn,
  moveOrdersFn,
  setOrderReadyFn,
  setOrdersReadyFn,
  settleRiderFn,
  unassignOrderFn,
  unsettledDeliveriesFn,
} from '#/modules/deliveries/server/delivery-orders'
import {
  markStopDeliveredFn,
  markStopFailedFn,
} from '#/modules/deliveries/server/delivery-plans'
import { editOrderFn, orderDetailFn } from '#/modules/orders/server/orders'
import { liveRefetch } from '#/modules/riders/hooks/use-rider-live'

const ordersKey = (warehouseId: string, date: string) =>
  ['delivery-orders', warehouseId, date] as const
const unsettledKey = (warehouseId: string) =>
  ['delivery-unsettled', warehouseId] as const

/** The day's delivery orders with their stage; new ones arrive on their own. */
export function useDeliveryOrders(warehouseId: string, date: string) {
  return useQuery({
    queryKey: ordersKey(warehouseId, date),
    ...liveRefetch,
    queryFn: async () =>
      unwrap(await deliveryOrdersFn({ data: { warehouseId, date } })),
  })
}

/** Days with open delivery orders and how many wait for a rider. */
export function useDeliveryDays(warehouseId: string, enabled = true) {
  return useQuery({
    queryKey: ['delivery-days', warehouseId],
    enabled,
    ...liveRefetch,
    queryFn: async () =>
      unwrap(await deliveryDaysFn({ data: { warehouseId } })),
  })
}

/** Riders with delivered stops waiting for «Liquidar entregas». */
export function useUnsettled(warehouseId: string) {
  return useQuery({
    queryKey: unsettledKey(warehouseId),
    queryFn: async () =>
      unwrap(await unsettledDeliveriesFn({ data: { warehouseId } })),
  })
}

/** One order with its lines (and photos), for the products dialog. */
export function useOrderDetail(orderId: string) {
  return useQuery({
    queryKey: ['delivery-order-detail', orderId],
    queryFn: async () => unwrap(await orderDetailFn({ data: { orderId } })),
  })
}

/** Runs a delivery write: toasts the outcome and refreshes every delivery query. */
function useDeliveryRunner() {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const run = useCallback(
    async <T>(action: () => Promise<Result<T>>, options: ActionOptions<T>) => {
      setPending(true)
      try {
        return await runAction(action, options, {
          invalidate: () =>
            queryClient.invalidateQueries({
              predicate: ({ queryKey }) =>
                typeof queryKey[0] === 'string' &&
                (queryKey[0].startsWith('delivery') ||
                  queryKey[0] === 'delivery-plan'),
            }),
          notifySuccess: (message) => toast.success(message),
          notifyError: (message) => toast.error(message),
        })
      } finally {
        setPending(false)
      }
    },
    [queryClient],
  )
  return { pending, run }
}

/** «Liquidar entregas» of one rider (used in Entregas and in Repartos). */
export function useSettleRider(warehouseId: string) {
  const { pending, run } = useDeliveryRunner()
  return {
    pending,
    settleRider: (riderId: string) =>
      run(() => settleRiderFn({ data: { warehouseId, riderId } }), {
        success: 'Entregas liquidadas en la caja.',
      }),
  }
}

/** Writes of the Pedidos tab: each toasts the outcome and refreshes every delivery query. */
export function useDeliveryOrderActions(warehouseId: string, date: string) {
  const { pending, run } = useDeliveryRunner()
  return {
    pending,
    editLines: (
      orderId: string,
      changes: Array<{ presentationId: string; quantity: number }>,
    ) =>
      run(() => editOrderFn({ data: { orderId, changes, add: [] } }), {
        success: 'Pedido actualizado. El cliente ve el nuevo total.',
      }),
    setReady: (orderId: string, ready: boolean) =>
      run(() => setOrderReadyFn({ data: { orderId, ready } }), {
        success: ready ? 'Pedido listo.' : 'Pedido regresado a revisión.',
      }),
    // No toast: the selection bar shows the result where the next press goes.
    setManyReady: (orderIds: string[]) =>
      run(
        () =>
          setOrdersReadyFn({ data: { warehouseId, orderIds, ready: true } }),
        {},
      ),
    moveToDay: (orderIds: string[], day: string) =>
      run(() => moveOrdersFn({ data: { warehouseId, orderIds, date: day } }), {
        success: `${orderIds.length === 1 ? 'Pedido pasado' : `${orderIds.length} pedidos pasados`} al ${formatPlanDate(day)}.`,
      }),
    assign: (riderId: string, orderIds: string[]) =>
      run(
        () =>
          assignOrdersFn({ data: { warehouseId, date, riderId, orderIds } }),
        { success: 'Pedidos asignados. La ruta se calculó.' },
      ),
    unassign: (orderId: string) =>
      run(() => unassignOrderFn({ data: { orderId } }), {
        success: 'Pedido regresado a la lista.',
      }),
    settleRider: (riderId: string) =>
      run(() => settleRiderFn({ data: { warehouseId, riderId } }), {
        success: 'Entregas liquidadas en la caja.',
      }),
    markDelivered: (stopId: string, cashReportedCents: number | null) =>
      run(
        () =>
          markStopDeliveredFn({
            data: { stopId, markId: crypto.randomUUID(), cashReportedCents },
          }),
        { success: 'Entrega corregida.' },
      ),
    markFailed: (
      stopId: string,
      reason: StopFailReason,
      action: StopFailAction,
    ) =>
      run(
        () =>
          markStopFailedFn({
            data: {
              stopId,
              markId: crypto.randomUUID(),
              reason,
              action,
            },
          }),
        {
          success:
            action === 'Cancelar'
              ? 'Pedido cancelado y stock devuelto.'
              : 'Pedido reprogramado para otro día.',
        },
      ),
    invalidateKeys: { ordersKey: ordersKey(warehouseId, date) },
  }
}

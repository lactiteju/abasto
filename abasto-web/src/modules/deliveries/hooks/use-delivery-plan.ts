import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { runAction } from '#/hooks/use-action-runner'
import type { ActionOptions } from '#/hooks/use-action-runner'
import type {
  StopFailAction,
  StopFailReason,
} from '#/modules/deliveries/lib/stop-marks'
import { unwrap } from '#/lib/boundary'
import { liveRefetch } from '#/modules/riders/hooks/use-rider-live'
import type { Result } from '#/lib/boundary'
import {
  confirmPlanFn,
  deliveryPlanFn,
  markStopDeliveredFn,
  markStopFailedFn,
  moveStopFn,
  proposePlanFn,
  reorderRunFn,
  settleStopsFn,
} from '#/modules/deliveries/server/delivery-plans'

export const deliveryPlanKey = (warehouseId: string, date: string) =>
  ['delivery-plan', warehouseId, date] as const

/** The day's plan and its loose orders; refreshed after every write. */
export function useDeliveryPlan(
  warehouseId: string,
  date: string,
  enabled: boolean,
  options: { live?: boolean } = {},
) {
  return useQuery({
    queryKey: deliveryPlanKey(warehouseId, date),
    enabled,
    ...(options.live ? liveRefetch : {}),
    queryFn: async () =>
      unwrap(await deliveryPlanFn({ data: { warehouseId, date } })),
  })
}

/** Write actions on the plan: each toasts the outcome and refreshes the day. */
export function usePlanActions(warehouseId: string, date: string) {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const run = useCallback(
    async <T>(action: () => Promise<Result<T>>, options: ActionOptions<T>) => {
      setPending(true)
      try {
        return await runAction(action, options, {
          invalidate: () =>
            queryClient.invalidateQueries({
              queryKey: deliveryPlanKey(warehouseId, date),
            }),
          notifySuccess: (message) => toast.success(message),
          notifyError: (message) => toast.error(message),
        })
      } finally {
        setPending(false)
      }
    },
    [queryClient, warehouseId, date],
  )
  return {
    pending,
    propose: (riderIds: string[]) =>
      run(() => proposePlanFn({ data: { warehouseId, date, riderIds } }), {
        success: 'Reparto propuesto.',
      }),
    move: (stopId: string, toRunId: string) =>
      run(() => moveStopFn({ data: { stopId, toRunId } }), {
        success: 'Pedido movido y rutas recalculadas.',
      }),
    reorder: (runId: string, stopIds: string[]) =>
      run(() => reorderRunFn({ data: { runId, stopIds } }), {
        success: 'Orden actualizado.',
      }),
    confirm: (planId: string) =>
      run(() => confirmPlanFn({ data: { planId } }), {
        success: 'Plan confirmado. Los pedidos quedan En camino.',
      }),
    markDelivered: (input: {
      stopId: string
      markId: string
      cashReportedCents: number | null
    }) =>
      run(() => markStopDeliveredFn({ data: input }), {
        success: 'Parada marcada como entregada.',
      }),
    markFailed: (input: {
      stopId: string
      markId: string
      reason: StopFailReason
      note: string
      action: StopFailAction
    }) =>
      run(() => markStopFailedFn({ data: input }), {
        success:
          input.action === 'Cancelar'
            ? 'Pedido cancelado y stock devuelto.'
            : 'Pedido reprogramado para otro día.',
      }),
    settle: (planId: string) =>
      run(() => settleStopsFn({ data: { planId } }), {
        success: 'Cobros de entregas registrados en la caja.',
      }),
  }
}

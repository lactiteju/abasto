import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { runAction } from '#/hooks/use-action-runner'
import type { ActionOptions } from '#/hooks/use-action-runner'
import { unwrap } from '#/lib/boundary'
import type { Result } from '#/lib/boundary'
import {
  confirmPlanFn,
  deliveryPlanFn,
  moveStopFn,
  proposePlanFn,
  reorderRunFn,
} from '#/modules/deliveries/server/delivery-plans'

export const deliveryPlanKey = (warehouseId: string, date: string) =>
  ['delivery-plan', warehouseId, date] as const

/** The day's plan and its loose orders; refreshed after every write. */
export function useDeliveryPlan(
  warehouseId: string,
  date: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: deliveryPlanKey(warehouseId, date),
    enabled,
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
  }
}

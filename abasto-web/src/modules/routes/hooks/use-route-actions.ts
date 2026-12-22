import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { runAction } from '#/hooks/use-action-runner'
import type { ActionOptions } from '#/hooks/use-action-runner'
import type { Result } from '#/lib/boundary'
import { routesQueryKey } from '#/modules/routes/hooks/use-routes-overview'
import {
  createRouteFn,
  optimizeRouteFn,
  recomputeRouteFn,
  saveRoutePointsFn,
  setRouteActiveFn,
  setWarehouseLocationFn,
  updateRouteFn,
} from '#/modules/routes/server/routes'

type PointsInput = Array<{
  latitude: number
  longitude: number
  label: string
}>

/**
 * Write actions of Rutas. Each resolves to `{ data }` on success (the page
 * reloads) or to `undefined` after showing the server message as a toast.
 */
export function useRouteActions(warehouseId: string) {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const run = useCallback(
    async <T>(
      action: () => Promise<Result<T>>,
      options: string | ActionOptions<T>,
    ) => {
      setPending(true)
      try {
        return await runAction(
          action,
          typeof options === 'string' ? { success: options } : options,
          {
            invalidate: () =>
              queryClient.invalidateQueries({
                queryKey: routesQueryKey(warehouseId),
              }),
            notifySuccess: (message) => toast.success(message),
            notifyError: (message) => toast.error(message),
          },
        )
      } finally {
        setPending(false)
      }
    },
    [queryClient, warehouseId],
  )
  return {
    pending,
    create: (input: {
      warehouseId: string
      name: string
      color: string
      defaultRiderId: string | null
    }) => run(() => createRouteFn({ data: input }), 'Recorrido creado.'),
    update: (input: {
      routeId: string
      name: string
      color: string
      defaultRiderId: string | null
    }) => run(() => updateRouteFn({ data: input }), 'Recorrido actualizado.'),
    setActive: (routeId: string, active: boolean) =>
      run(
        () => setRouteActiveFn({ data: { routeId, active } }),
        active ? 'Recorrido restaurado.' : 'Recorrido archivado.',
      ),
    setLocation: (latitude: number, longitude: number) =>
      run(
        () =>
          setWarehouseLocationFn({
            data: { warehouseId, latitude, longitude },
          }),
        'Ubicación del almacén guardada.',
      ),
    savePoints: (routeId: string, points: PointsInput) =>
      run(
        () => saveRoutePointsFn({ data: { routeId, points } }),
        'Puntos guardados.',
      ),
    /** Saves the points, then optimizes: one click, one outcome. */
    saveAndOptimize: (routeId: string, points: PointsInput) =>
      run(async () => {
        const saved = await saveRoutePointsFn({ data: { routeId, points } })
        return saved.ok ? optimizeRouteFn({ data: { routeId } }) : saved
      }, 'Recorrido guardado, optimizado y trazado.'),
    /** Saves the points, then recomputes the path in the user's order. */
    saveAndRecompute: (routeId: string, points: PointsInput) =>
      run(async () => {
        const saved = await saveRoutePointsFn({ data: { routeId, points } })
        return saved.ok ? recomputeRouteFn({ data: { routeId } }) : saved
      }, 'Recorrido guardado y recalculado en este orden.'),
    optimize: (routeId: string) =>
      run(
        () => optimizeRouteFn({ data: { routeId } }),
        'Recorrido optimizado y trazado.',
      ),
    recompute: (routeId: string) =>
      run(
        () => recomputeRouteFn({ data: { routeId } }),
        'Recorrido recalculado en este orden.',
      ),
  }
}

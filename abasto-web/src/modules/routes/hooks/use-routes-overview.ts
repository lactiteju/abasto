import { useQuery } from '@tanstack/react-query'

import { unwrap } from '#/lib/boundary'
import { getRouteFn, routesOverviewFn } from '#/modules/routes/server/routes'

export const routesQueryKey = (warehouseId: string) =>
  ['routes', warehouseId] as const

/** Routes of a warehouse, kept fresh by invalidation after every write. */
export function useRoutesOverview(warehouseId: string) {
  return useQuery({
    queryKey: [...routesQueryKey(warehouseId), 'list'],
    queryFn: async () =>
      unwrap(await routesOverviewFn({ data: { warehouseId } })),
  })
}

/** One route with its ordered points. */
export function useRouteDetail(warehouseId: string, routeId: string) {
  return useQuery({
    queryKey: [...routesQueryKey(warehouseId), 'detail', routeId],
    queryFn: async () => unwrap(await getRouteFn({ data: { routeId } })),
  })
}

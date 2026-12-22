import { useQuery } from '@tanstack/react-query'

import { unwrap } from '#/lib/boundary'
import { deliveryOutingsFn } from '#/modules/outings/server/delivery-outings'
import { liveRefetch } from '#/modules/riders/hooks/use-rider-live'

/** The key starts with `delivery` so every delivery write refreshes it. */
export function useDeliveryOutings(warehouseId: string) {
  return useQuery({
    queryKey: ['delivery-outings', warehouseId],
    ...liveRefetch,
    queryFn: async () =>
      unwrap(await deliveryOutingsFn({ data: { warehouseId } })),
  })
}

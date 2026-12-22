import { useQuery } from '@tanstack/react-query'

import { unwrap } from '#/lib/boundary'
import { riderFileFn } from '#/modules/riders/server/rider-directory'

/** A rider's latest outings, loaded when their file is opened. */
export function useRiderFile(riderId: string) {
  return useQuery({
    queryKey: ['rider-file', riderId],
    queryFn: async () => unwrap(await riderFileFn({ data: { riderId } })),
  })
}

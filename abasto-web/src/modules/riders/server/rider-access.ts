import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  grantRiderAccessInput,
  riderAccessInput,
  riderAccessPasswordInput,
} from '#/modules/riders/lib/rider-access-inputs'
import {
  getRiderAccess,
  grantRiderAccess,
  setRiderAccessPassword,
} from '#/modules/riders/services/rider-access'

/** Owner or warehouse manager: the rider's app sign-in, or null. */
export const riderAccessFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getRiderAccess(actor, parseInput(riderAccessInput, data).riderId),
    ),
  )

export const grantRiderAccessFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      grantRiderAccess(actor, parseInput(grantRiderAccessInput, data)),
    ),
  )

export const riderAccessPasswordFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setRiderAccessPassword(actor, parseInput(riderAccessPasswordInput, data)),
    ),
  )

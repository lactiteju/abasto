import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  confirmPlanInput,
  deliveryPlanInput,
  moveStopInput,
  proposePlanInput,
  reorderRunInput,
} from '#/modules/deliveries/lib/delivery-plan-inputs'
import {
  confirmPlan,
  getDeliveryPlan,
  moveStop,
  proposePlan,
  reorderRun,
} from '#/modules/deliveries/services/delivery-plans'

/** The day's plan (or null) and how many pending orders it still misses. */
export const deliveryPlanFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getDeliveryPlan(actor, parseInput(deliveryPlanInput, data)),
    ),
  )

export const proposePlanFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      proposePlan(actor, parseInput(proposePlanInput, data)),
    ),
  )

export const moveStopFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => moveStop(actor, parseInput(moveStopInput, data))),
  )

export const reorderRunFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      reorderRun(actor, parseInput(reorderRunInput, data)),
    ),
  )

export const confirmPlanFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      confirmPlan(actor, parseInput(confirmPlanInput, data)),
    ),
  )

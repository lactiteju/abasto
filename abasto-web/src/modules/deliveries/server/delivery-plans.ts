import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  confirmPlanInput,
  deliveryPlanInput,
  markStopDeliveredInput,
  markStopFailedInput,
  moveStopInput,
  proposePlanInput,
  reorderRunInput,
  settleStopsInput,
} from '#/modules/deliveries/lib/delivery-plan-inputs'
import {
  confirmPlan,
  getDeliveryPlan,
  moveStop,
  proposePlan,
  reorderRun,
} from '#/modules/deliveries/services/delivery-plans'
import {
  markStopDelivered,
  markStopFailed,
  settleDeliveredStops,
} from '#/modules/deliveries/services/stop-marks'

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

export const markStopDeliveredFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      markStopDelivered(
        { kind: 'staff', actor },
        parseInput(markStopDeliveredInput, data),
      ),
    ),
  )

export const markStopFailedFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      markStopFailed(
        { kind: 'staff', actor },
        parseInput(markStopFailedInput, data),
      ),
    ),
  )

export const settleStopsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      settleDeliveredStops(actor, parseInput(settleStopsInput, data)),
    ),
  )

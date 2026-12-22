import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  assignInput,
  cancelAssignmentInput,
  createRiderInput,
  editLoadInput,
  overviewInput,
  rechargeInput,
  setActiveInput,
  settleInput,
  updateRiderInput,
} from '#/modules/riders/lib/rider-inputs'
import { getRidersOverview } from '#/modules/riders/server/riders-overview'
import {
  assignRider,
  cancelAssignment,
  settleAssignment,
} from '#/modules/riders/services/assignments'
import { editSettlement } from '#/modules/riders/services/settlement-edit'
import { editAssignmentLoad } from '#/modules/riders/services/assignment-edit'
import { rechargeAssignment } from '#/modules/riders/services/recharge'
import { warehouseRequest } from '#/modules/warehouses/server/active-warehouse-cookie'
import { registerRider } from '#/modules/riders/services/rider-registration'
import { setRiderActive, updateRider } from '#/modules/riders/services/riders'

export const ridersOverviewFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { warehouseId } = parseInput(overviewInput, data)
      const request = warehouseRequest(warehouseId)
      const overview = await getRidersOverview(
        actor,
        warehouseId,
        request.cookieId,
      )
      request.remember(overview.selectedId)
      return overview
    }),
  )

export const createRiderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      registerRider(actor, parseInput(createRiderInput, data)),
    ),
  )

export const updateRiderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      updateRider(actor, parseInput(updateRiderInput, data)),
    ),
  )

export const setRiderActiveFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setRiderActive(actor, parseInput(setActiveInput, data)),
    ),
  )

export const assignRiderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => assignRider(actor, parseInput(assignInput, data))),
  )

export const settleAssignmentFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      settleAssignment(actor, parseInput(settleInput, data)),
    ),
  )

export const cancelAssignmentFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      cancelAssignment(actor, parseInput(cancelAssignmentInput, data)),
    ),
  )

export const rechargeAssignmentFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      rechargeAssignment(actor, parseInput(rechargeInput, data)),
    ),
  )

export const editAssignmentLoadFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      editAssignmentLoad(actor, parseInput(editLoadInput, data)),
    ),
  )

export const editSettlementFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      editSettlement(actor, parseInput(settleInput, data)),
    ),
  )

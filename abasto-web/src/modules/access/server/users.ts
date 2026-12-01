import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { warehouseRoles } from '#/modules/access/db/schema'
import {
  assignWarehouse,
  createStaffUser,
  deleteStaffUser,
  listUsers,
  resetStaffPassword,
  setStaffDisabled,
  unassignWarehouse,
  updateStaffUser,
} from '#/modules/access/services/access'

const newUserInput = z.object({
  name: z.string(),
  // Fields are checked together by the service so every problem is reported.
  username: z.string(),
  password: z.string(),
})
const assignmentKey = { userId: z.string(), warehouseId: z.string() }
const assignInput = z.object({
  ...assignmentKey,
  role: z.enum(warehouseRoles, { message: 'Elige un rol válido.' }),
})
const unassignInput = z.object(assignmentKey)
const userKey = { userId: z.string().min(1) }
const updateInput = z.object({
  ...userKey,
  name: z.string(),
  username: z.string(),
})
const resetInput = z.object({ ...userKey, password: z.string() })
const disabledInput = z.object({ ...userKey, disabled: z.boolean() })
const deleteInput = z.object(userKey)

export const listUsersFn = createServerFn({ method: 'GET' }).handler(() =>
  runWithActor((actor) => listUsers(actor)),
)

export const createStaffUserFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof newUserInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      createStaffUser(actor, parseInput(newUserInput, data)),
    ),
  )

export const assignWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof assignInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      assignWarehouse(actor, parseInput(assignInput, data)),
    ),
  )

export const unassignWarehouseFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof unassignInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      unassignWarehouse(actor, parseInput(unassignInput, data)),
    ),
  )

export const updateStaffUserFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof updateInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      updateStaffUser(actor, parseInput(updateInput, data)),
    ),
  )

export const resetStaffPasswordFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof resetInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      resetStaffPassword(actor, parseInput(resetInput, data)),
    ),
  )

export const setStaffDisabledFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof disabledInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      setStaffDisabled(actor, parseInput(disabledInput, data)),
    ),
  )

export const deleteStaffUserFn = createServerFn({ method: 'POST' })
  .validator((data: z.input<typeof deleteInput>) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      deleteStaffUser(actor, parseInput(deleteInput, data)),
    ),
  )

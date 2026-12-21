import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import { can } from '#/modules/access/lib/policy'
import {
  approveRegistrationInput,
  registrationsListInput,
  rejectRegistrationInput,
} from '#/modules/registrations/lib/registration-inputs'
import type { RegistrationRow } from '#/modules/registrations/lib/registration-inputs'
import {
  approveRegistration,
  listRegistrations,
  rejectRegistration,
} from '#/modules/registrations/services/registrations'

/** Requests of a warehouse; empty for anyone who does not operate it. */
export const registrationsFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor): Promise<Array<RegistrationRow>> => {
      const { warehouseId } = parseInput(registrationsListInput, data)
      if (!can(actor, 'warehouse.operate', warehouseId)) return []
      const rows = await listRegistrations(actor, warehouseId)
      return rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
      }))
    }),
  )

export const approveRegistrationFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const { id, ...input } = parseInput(approveRegistrationInput, data)
      return approveRegistration(actor, id, input)
    }),
  )

export const rejectRegistrationFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor(async (actor) => {
      const input = parseInput(rejectRegistrationInput, data)
      await rejectRegistration(actor, input.id, input.reason)
      return { id: input.id }
    }),
  )

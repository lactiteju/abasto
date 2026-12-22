import { z } from 'zod'

import { AppError } from '#/lib/errors'

const id = z.string().min(1)
const whole = z.number().int()
const boxesAndUnits = { boxes: whole.optional(), units: whole.optional() }

export const overviewInput = z.object({ warehouseId: id.optional() })

/** A rider's phone as stored: 10 digits without separators, or null. */
export function cleanPhone(value?: string | null) {
  const digits = (value ?? '').replace(/[\s()-]/g, '')
  if (!digits) return null
  if (!/^\d{10}$/.test(digits)) {
    throw new AppError('invalid', 'El teléfono debe tener 10 dígitos.')
  }
  return digits
}

export const createRiderInput = z.object({
  warehouseId: id,
  name: z.string(),
  phone: z.string().optional(),
  username: z.string(),
  password: z.string(),
})

export const updateRiderInput = z.object({
  riderId: id,
  name: z.string(),
  phone: z.string().optional(),
})

export const riderFileInput = z.object({ riderId: id })

export const setActiveInput = z.object({ riderId: id, active: z.boolean() })

export const assignInput = z.object({
  riderId: id,
  /** Optional route the rider follows with this load. */
  routeId: id.nullish(),
  lines: z.array(z.object({ productId: id, ...boxesAndUnits })),
})

export const settleInput = z.object({
  assignmentId: id,
  deliveredCents: whole,
  lines: z.array(
    z.object({ lineId: id, ...boxesAndUnits, scrap: whole.optional() }),
  ),
})

export const cancelAssignmentInput = z.object({ assignmentId: id })

export const rechargeInput = z.object({
  assignmentId: id,
  lines: z.array(z.object({ productId: id, ...boxesAndUnits })),
})

export const editLoadInput = z.object({
  assignmentId: id,
  changes: z.array(z.object({ productId: id, ...boxesAndUnits })),
  add: z.array(z.object({ productId: id, ...boxesAndUnits })),
})

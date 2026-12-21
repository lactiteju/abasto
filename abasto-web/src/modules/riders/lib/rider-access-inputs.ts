import { z } from 'zod'

const riderId = z.string().min(1)

export const riderAccessInput = z.object({ riderId })

export const grantRiderAccessInput = z.object({
  riderId,
  username: z.string(),
  password: z.string(),
})

export const riderAccessPasswordInput = z.object({
  riderId,
  password: z.string(),
})

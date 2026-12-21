import { z } from 'zod'

const id = z.string().min(1)

export const registrationsListInput = z.object({ warehouseId: id })

export const approveRegistrationInput = z.object({
  id,
  username: z.string(),
  password: z.string(),
  customerName: z.string().optional(),
})

export const rejectRegistrationInput = z.object({ id, reason: z.string() })

/** A request as the console shows it (dates as ISO strings). */
export type RegistrationRow = {
  id: string
  status: 'Pendiente' | 'Aprobada' | 'Rechazada'
  businessName: string
  contactName: string
  phone: string
  email: string
  address: string
  warehouseName: string
  photoUrl: string
  reason: string | null
  createdAt: string
  reviewedAt: string | null
}

import { z } from 'zod'

const id = z.string().min(1)

export const incidentsListInput = z.object({ warehouseId: id })
export const resolveIncidentInput = z.object({
  id,
  resolution: z.enum(['Reposición', 'Solo registro']),
  note: z.string(),
})

/** An incident as the console shows it (dates as ISO strings). */
export type IncidentRow = {
  id: string
  status: 'Abierta' | 'Resuelta'
  customerName: string
  productName: string
  presentationName: string
  type: 'Dañado' | 'Faltante' | 'Producto equivocado'
  quantity: number
  description: string
  resolution: 'Reposición' | 'Solo registro' | null
  note: string | null
  photoUrl: string
  createdAt: string
  resolvedAt: string | null
}

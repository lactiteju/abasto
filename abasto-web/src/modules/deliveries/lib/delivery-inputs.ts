import { z } from 'zod'

const id = z.string().min(1)

export const deliveryEnabledInput = z.object({ enabled: z.boolean() })

export const deliveryCutoffInput = z.object({ cutoff: z.string() })

export const warehouseDeliveryInput = z.object({
  warehouseId: id,
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  rings: z.array(z.object({ maxKm: z.number(), feeCents: z.number().int() })),
})

export const deliveryOrderInput = z.object({ orderId: id })
export const assignRiderInput = z.object({ orderId: id, riderId: id })
export const counterDeliveriesInput = z.object({ warehouseId: id })

/** A delivery row of the counter panel (dates as ISO strings). */
export type DeliveryRow = {
  orderId: string
  customerName: string
  totalCents: number
  feeCents: number
  cashTenderedCents: number | null
  status: 'Pendiente' | 'En camino' | 'Entregado' | 'Cancelado'
  address: string
  references: string
  phone: string
  distanceKm: number
  riderId: string | null
  riderName: string | null
  createdAt: string
  /** Delivery day, YYYY-MM-DD. */
  deliveryDate: string
}

export type CounterDeliveriesData = {
  deliveries: Array<DeliveryRow>
  riders: Array<{ id: string; name: string }>
}

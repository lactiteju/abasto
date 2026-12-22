import { businessDate } from '#/lib/utils/format'
import { deliveryDayLabel } from '#/modules/counter/lib/order-format'
import type { DeliveryRow } from '#/modules/deliveries/lib/delivery-inputs'
import type { OrderSummary } from '#/modules/orders/services/order-reads'

export type OrderNextStep = 'charge' | 'assign' | 'dispatch' | 'deliver'

/** The one thing an open order is waiting for; null when nobody has to act. */
export function orderNextStep(
  order: Pick<OrderSummary, 'status' | 'fulfillment'>,
  delivery?: Pick<DeliveryRow, 'status' | 'riderId'>,
): OrderNextStep | null {
  if (order.status !== 'Reservado') return null
  if (order.fulfillment === 'pickup') return 'charge'
  if (delivery?.status === 'En camino') return 'deliver'
  if (delivery?.status !== 'Pendiente') return null
  return delivery.riderId ? 'dispatch' : 'assign'
}

const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10)

/** When a delivery (YYYY-MM-DD) is due, by the Mexico City day. */
export function deliveryDue(date: string, now: Date) {
  const today = businessDate(now)
  if (date < today) {
    return {
      label: `Atrasado: era para ${deliveryDayLabel(date)}`,
      late: true,
    }
  }
  if (date === today) return { label: 'Entregar hoy', late: false }
  if (date === nextDay(today)) return { label: 'Entregar mañana', late: false }
  return { label: `Entregar ${deliveryDayLabel(date)}`, late: false }
}

const soonMs = 3 * 3_600_000

/** A reservation in its last three hours. */
export const expiresSoon = (expiresAt: Date, now: Date) =>
  expiresAt.getTime() - now.getTime() <= soonMs

import { businessDate } from '#/lib/utils/format'
import { formatBps, formatCents } from '#/modules/pricing/lib/money'

type Rule = {
  minQuantity: number
  discountBps: number | null
  priceCents: number | null
}

/** "PED-3F2A9C1E": the first 8 characters of the order id. */
export const orderCode = (id: string) => `PED-${id.slice(0, 8).toUpperCase()}`

/** What rule priced a line: "12.5% desde 5", an agreed price, or the list price. */
export function appliedRuleLabel(rule: Rule | null): string {
  if (!rule) return 'Precio de lista'
  if (rule.priceCents !== null) {
    return `Precio pactado ${formatCents(rule.priceCents)} desde ${rule.minQuantity}`
  }
  return `${formatBps(rule.discountBps ?? 0)}% desde ${rule.minQuantity}`
}

/**
 * "Precio de lista" and "Condición aplicada" only say something when a line
 * was priced by a customer rule; otherwise they repeat the final price.
 */
export const hasCustomerRule = (lines: ReadonlyArray<{ rule: Rule | null }>) =>
  lines.some((line) => line.rule !== null)

export const quoteRuleLabel = appliedRuleLabel

/** "Vence en 1 h 30 min", or "Venció" once the time has passed. */
export function expiryLabel(expiresAt: Date, now: Date): string {
  const minutes = Math.floor((expiresAt.getTime() - now.getTime()) / 60_000)
  if (minutes <= 0) return 'Venció'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `Vence en ${rest} min`
  return rest ? `Vence en ${hours} h ${rest} min` : `Vence en ${hours} h`
}

/** "miércoles 23 de diciembre" from a YYYY-MM-DD delivery day. */
export const deliveryDayLabel = (date: string) =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${date}T00:00:00Z`))

/** Reserved note of an order: delivery orders never expire. */
export const reservedNote = (
  order: { fulfillment: string; expiresAt: Date },
  now: Date,
) =>
  order.fulfillment === 'delivery'
    ? 'A domicilio'
    : expiryLabel(order.expiresAt, now)

const timeFormat = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})
const dayFormat = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

/** "Hoy 2:48 p. m.", "Ayer 9:05 a. m." or "02 dic 2026 2:48 p. m." (Mexico City). */
export function orderDateLabel(createdAt: Date, now: Date): string {
  const day = businessDate(createdAt)
  const time = timeFormat.format(createdAt).replace(/\s/g, ' ')
  if (day === businessDate(now)) return `Hoy ${time}`
  const yesterday = businessDate(new Date(now.getTime() - 86_400_000))
  if (day === yesterday) return `Ayer ${time}`
  return `${dayFormat.format(createdAt).replace(/\./g, '')} ${time}`
}

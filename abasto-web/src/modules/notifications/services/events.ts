/**
 * Business events that notify a customer. Each helper runs inside the
 * caller's transaction (it only writes the outbox) and is a no-op when the
 * customer has no store login yet.
 */
import { eq } from 'drizzle-orm'
import { customers } from '#/modules/customers/db/schema'
import { messages } from '#/modules/notifications/lib/messages'
import { enqueuePush } from '#/modules/notifications/services/outbox'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { businessTimeZone } from '#/modules/orders/services/clock'

type OrderFacts = {
  id: string
  customerId: string
  totalCents: number
  fulfillment: 'pickup' | 'delivery'
  expiresAt: Date
}

const expiresFormat = new Intl.DateTimeFormat('es-MX', {
  timeZone: businessTimeZone,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

async function userOfCustomer(tx: Pick<Tx, 'select'>, customerId: string) {
  const row = (
    await tx
      .select({ userId: customers.userId })
      .from(customers)
      .where(eq(customers.id, customerId))
  ).at(0)
  return row?.userId ?? null
}

async function toCustomer(
  tx: Tx,
  order: Pick<OrderFacts, 'id' | 'customerId'>,
  kind: string,
  copy: { title: string; body: string },
) {
  const userId = await userOfCustomer(tx, order.customerId)
  if (!userId) return
  await enqueuePush(tx, {
    kind,
    dedupeKey: `${kind}:${order.id}`,
    recipient: { userId },
    ...copy,
    data: { orderId: order.id },
  })
}

/** Apartado confirmado (pickup) or pedido confirmado (delivery). */
export const notifyOrderPlaced = (tx: Tx, order: OrderFacts) =>
  toCustomer(
    tx,
    order,
    'order-placed',
    messages.orderPlaced(
      order.totalCents,
      order.fulfillment === 'pickup'
        ? expiresFormat.format(order.expiresAt)
        : null,
    ),
  )

export const notifyOrderExpired = (tx: Tx, order: OrderFacts) =>
  toCustomer(tx, order, 'order-expired', messages.orderExpired())

/** Recogido (pickup) or Entregado (delivery). */
export const notifyOrderClosed = (tx: Tx, order: OrderFacts) =>
  toCustomer(
    tx,
    order,
    'order-closed',
    order.fulfillment === 'delivery'
      ? messages.orderDelivered(order.totalCents)
      : messages.orderPickedUp(order.totalCents),
  )

export async function notifyOrderExpiring(
  tx: Tx,
  order: OrderFacts,
  hoursLeft: number,
) {
  await toCustomer(
    tx,
    order,
    'order-expiring',
    messages.orderExpiring(hoursLeft),
  )
}

/** Incidencia resuelta; the app opens the order it belongs to. */
export async function notifyIncidentResolved(
  tx: Tx,
  incident: { id: string; customerId: string; orderId: string },
) {
  const userId = await userOfCustomer(tx, incident.customerId)
  if (!userId) return
  await enqueuePush(tx, {
    kind: 'incident-resolved',
    dedupeKey: `incident-resolved:${incident.id}`,
    recipient: { userId },
    ...messages.incidentResolved(),
    data: { orderId: incident.orderId },
  })
}

/** Registro aprobado: goes to the device that sent the request. */
export const notifyRegistrationApproved = (tx: Tx, registrationId: string) =>
  enqueuePush(tx, {
    kind: 'registration-approved',
    dedupeKey: `registration-approved:${registrationId}`,
    recipient: { registrationRequestId: registrationId },
    ...messages.registrationApproved(),
    data: { registrationId },
  })

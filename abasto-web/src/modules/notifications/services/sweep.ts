/**
 * Periodic sweep for the time-driven notifications: "apartado por vencer"
 * (once per order, before `expiresAt`) and "apartado vencido" for orders no
 * one touched (the lazy expiry only runs when someone writes to the
 * warehouse). Also retries any notification still waiting in the outbox.
 */
import { and, eq, gt, inArray, lte } from 'drizzle-orm'
import { db } from '#/db'
import { orders } from '#/modules/orders/db/schema'
import { now } from '#/modules/orders/services/clock'
import { expireOverdueOrders } from '#/modules/orders/services/expiry'
import { readReservationHours } from '#/modules/orders/services/reservation-settings'
import { notifyOrderExpiring } from '#/modules/notifications/services/events'
import { flushPushOutbox } from '#/modules/notifications/services/outbox'

const hourMs = 3_600_000

/** Hours before expiry to warn; `PUSH_EXPIRY_REMINDER_HOURS`, default 3. */
export function reminderWindowHours(
  env: Record<string, string | undefined> = process.env,
) {
  const value = Number(env.PUSH_EXPIRY_REMINDER_HOURS)
  return Number.isFinite(value) && value > 0 ? value : 3
}

export type SweepResult = { expired: number; reminded: number; sent: number }

export async function sweepOrderPushes(
  windowHours = reminderWindowHours(),
): Promise<SweepResult> {
  const at = now()

  // 1. Expire what is overdue so the "vencido" push goes out on time.
  const overdue = await db
    .selectDistinct({ warehouseId: orders.warehouseId })
    .from(orders)
    .where(
      and(
        eq(orders.fulfillment, 'pickup'),
        eq(orders.status, 'Reservado'),
        lte(orders.expiresAt, at),
      ),
    )
  for (const { warehouseId } of overdue) {
    await db.transaction((tx) => expireOverdueOrders(tx, warehouseId))
  }

  // 2. Warn the ones about to expire, once each. A short reservation never
  // warns in its first half.
  const reservationHours = await db.transaction((tx) =>
    readReservationHours(tx),
  )
  const window = Math.min(windowHours, reservationHours / 2) * hourMs
  const soon = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.fulfillment, 'pickup'),
        inArray(orders.status, ['Reservado']),
        gt(orders.expiresAt, at),
        lte(orders.expiresAt, new Date(at.getTime() + window)),
      ),
    )
  let reminded = 0
  for (const order of soon) {
    const hoursLeft = Math.ceil(
      (order.expiresAt.getTime() - at.getTime()) / hourMs,
    )
    await db.transaction((tx) => notifyOrderExpiring(tx, order, hoursLeft))
    reminded++
  }

  return {
    expired: overdue.length,
    reminded,
    sent: await flushPushOutbox(),
  }
}

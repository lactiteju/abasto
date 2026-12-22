/**
 * Orders demo for development: one batch of orders in every state the counter
 * shows, placed through the real services. Each run adds a new batch; it never
 * deletes or changes what exists, and it is not part of the production seed.
 */
import { and, asc, eq, gte, isNull, or, sql } from 'drizzle-orm'
import { db } from '#/db'
import { demoProfileFor } from '#/db/seed/delivery-demo-data'
import { AppError } from '#/lib/errors'
import type { Actor } from '#/modules/access/lib/policy'
import {
  getOpenCashSession,
  openCashSession,
} from '#/modules/cash/services/cash-sessions'
import { presentations } from '#/modules/catalog/db/schema'
import { customers } from '#/modules/customers/db/schema'
import {
  assignRider,
  markDelivered,
  markOnTheWay,
  placeDeliveryOrder,
} from '#/modules/deliveries/services/deliveries'
import { lots } from '#/modules/inventory/db/schema'
import { businessDate, useClock } from '#/modules/orders/services/clock'
import { expireOverdueOrders } from '#/modules/orders/services/expiry'
import {
  cancelOrder,
  pickupOrder,
} from '#/modules/orders/services/order-actions'
import { createOrder } from '#/modules/orders/services/orders'
import { readReservationHours } from '#/modules/orders/services/reservation-settings'
import { riders } from '#/modules/riders/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

type Scenario = {
  label: string
  /** Hours before now the order was placed. */
  hoursAgo: number
  /** Different products in the order. */
  products: number
  notes?: string
} & (
  | { kind: 'pickup'; end?: 'paid' | 'cancelled' }
  | {
      kind: 'delivery'
      stage: 'unassigned' | 'assigned' | 'onTheWay' | 'delivered'
      /** The customer pays with a larger note and expects change. */
      change?: boolean
    }
)

/** Oldest first, so every order is placed after the ones before it. */
const scenarios = (reservationHours: number): Array<Scenario> =>
  [
    {
      kind: 'pickup',
      label: 'Reserva vencida',
      hoursAgo: reservationHours + 5,
      products: 1,
    },
    {
      kind: 'delivery',
      label: 'Reparto atrasado sin repartidor',
      hoursAgo: 96,
      products: 2,
      stage: 'unassigned',
    },
    {
      kind: 'pickup',
      label: 'Reserva por vencer',
      hoursAgo: reservationHours - 1.5,
      products: 2,
    },
    {
      kind: 'delivery',
      label: 'Reparto en camino, paga con cambio',
      hoursAgo: 30,
      products: 2,
      stage: 'onTheWay',
      change: true,
    },
    {
      kind: 'delivery',
      label: 'Reparto con repartidor asignado',
      hoursAgo: 28,
      products: 1,
      stage: 'assigned',
    },
    {
      kind: 'delivery',
      label: 'Reparto entregado y cobrado',
      hoursAgo: 27,
      products: 1,
      stage: 'delivered',
    },
    { kind: 'pickup', label: 'Reserva de ayer', hoursAgo: 25, products: 3 },
    {
      kind: 'pickup',
      label: 'Venta entregada con cambio',
      hoursAgo: 5,
      products: 2,
      end: 'paid',
    },
    {
      kind: 'pickup',
      label: 'Pedido cancelado',
      hoursAgo: 4,
      products: 1,
      end: 'cancelled',
    },
    {
      kind: 'pickup',
      label: 'Pedido grande con nota',
      hoursAgo: 2,
      products: 5,
      notes: 'Pasa por él la camioneta blanca; separar los lácteos fríos.',
    },
    {
      kind: 'delivery',
      label: 'Reparto nuevo, paga con cambio',
      hoursAgo: 1,
      products: 2,
      stage: 'unassigned',
      change: true,
    },
    {
      kind: 'pickup',
      label: 'Reserva recién hecha',
      hoursAgo: 0.1,
      products: 1,
    },
  ] satisfies Array<Scenario>

const freeUnits = sql<number>`coalesce(sum(${lots.onHand} - ${lots.reserved}), 0)::int`

/** Default presentations with unexpired stock for at least three units. */
const sellable = (warehouseId: string) =>
  db
    .select({ id: presentations.id })
    .from(presentations)
    .innerJoin(lots, eq(lots.productId, presentations.productId))
    .where(
      and(
        eq(lots.warehouseId, warehouseId),
        eq(presentations.active, true),
        eq(presentations.isDefault, true),
        or(isNull(lots.expiresOn), gte(lots.expiresOn, businessDate())),
      ),
    )
    .groupBy(presentations.id, presentations.factor)
    .having(sql`${freeUnits} >= ${presentations.factor} * 3`)
    .orderBy(
      sql`${freeUnits} / ${presentations.factor} desc`,
      asc(presentations.id),
    )
    .limit(12)

/** The next $500 above the total, so there is always change to give. */
const largerNote = (totalCents: number) =>
  (Math.floor(totalCents / 50_000) + 1) * 50_000

export type OrdersDemoResult = {
  created: Array<{ label: string; orderId: string }>
  notes: Array<string>
}

export async function seedOrdersDemo({
  owner,
  warehouseName,
}: {
  owner: Actor
  warehouseName: string
}): Promise<OrdersDemoResult> {
  const result: OrdersDemoResult = { created: [], notes: [] }
  const profile = demoProfileFor(warehouseName)
  const warehouse = (
    await db
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(eq(warehouses.name, warehouseName))
  ).at(0)
  if (!profile || !warehouse) {
    result.notes.push(`Sin datos de demostración para «${warehouseName}».`)
    return result
  }
  const warehouseId = warehouse.id
  const buyers = (
    await db
      .select()
      .from(customers)
      .where(
        and(eq(customers.warehouseId, warehouseId), eq(customers.active, true)),
      )
      .orderBy(asc(customers.name))
  ).flatMap((row) => {
    const demo = profile.customers.find(({ name }) => name === row.name)
    return demo && row.userId ? [{ id: row.id, userId: row.userId, demo }] : []
  })
  const team = await db
    .select({ id: riders.id })
    .from(riders)
    .where(and(eq(riders.warehouseId, warehouseId), eq(riders.active, true)))
    .orderBy(asc(riders.name))
  if (!buyers.length || !team.length) {
    result.notes.push(
      `Faltan clientes o repartidores en «${warehouseName}»: corre antes \`bun run db:seed:delivery ${warehouseName}\`.`,
    )
    return result
  }
  if (!(await getOpenCashSession(owner, warehouseId))) {
    await openCashSession(owner, { warehouseId, openingCents: 50_000 })
    result.notes.push('La caja estaba cerrada: se abrió con $500.00.')
  }

  const startedAt = Date.now()
  const at = <T>(hoursAgo: number, run: () => Promise<T>) => {
    useClock(() => new Date(startedAt - hoursAgo * 3_600_000))
    return run().finally(() => useClock(null))
  }

  async function place(scenario: Scenario, index: number) {
    const buyer = buyers[index % buyers.length]
    const stock = await sellable(warehouseId)
    const lines = Array.from(
      { length: Math.min(scenario.products, stock.length) },
      (_, line) => ({
        presentationId: stock[(index + line) % stock.length].id,
        quantity: 1 + ((index + line) % 2),
      }),
    )
    const { id: customerId, userId, demo } = buyer
    if (scenario.kind === 'pickup') {
      const order = await at(scenario.hoursAgo, () =>
        createOrder(owner, {
          warehouseId,
          customerId,
          notes: scenario.notes,
          lines,
        }),
      )
      if (scenario.end === 'cancelled') await cancelOrder(owner, order.id)
      if (scenario.end === 'paid') {
        await pickupOrder(owner, order.id, {
          terms: 'contado',
          tenderedCents: largerNote(order.totalCents),
        })
      }
      return order.id
    }
    const orderId = await at(scenario.hoursAgo, () =>
      placeDeliveryOrder(
        { userId, customerId, customerName: demo.name },
        {
          warehouseId,
          lines,
          delivery: {
            address: demo.delivery.address,
            references: 'Pedido de demostración',
            phone: demo.phone.replace(/\s/g, ''),
            latitude: demo.delivery.latitude,
            longitude: demo.delivery.longitude,
            // Covers any demo order; the change is what the screens show.
            ...(scenario.change ? { cashTenderedCents: 500_000 } : {}),
          },
        },
      ),
    )
    if (scenario.stage === 'unassigned') return orderId
    await assignRider(owner, { orderId, riderId: team[index % team.length].id })
    if (scenario.stage === 'assigned') return orderId
    await markOnTheWay(owner, orderId)
    if (scenario.stage === 'delivered') await markDelivered(owner, orderId)
    return orderId
  }

  for (const [index, scenario] of scenarios(
    await readReservationHours(),
  ).entries()) {
    try {
      const orderId = await place(scenario, index)
      result.created.push({ label: scenario.label, orderId })
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      result.notes.push(`${scenario.label}: no se completó. ${error.message}`)
    }
  }
  await db.transaction((tx) => expireOverdueOrders(tx, warehouseId))
  return result
}

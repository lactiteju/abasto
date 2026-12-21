/**
 * Home delivery of store orders (dormant behind the owner's flag). The order
 * is a normal Reservado order that adds the zone fee to its total and never
 * expires; the warehouse assigns a rider and marks it En camino and Entregado.
 * Entregado is the delivery twin of a pickup: the same `deliverInTx` charges
 * the cash into the warehouse drawer and moves the stock.
 */
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { customers } from '#/modules/customers/db/schema'
import {
  deliveryPlanStops,
  deliveryZones,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import type { DeliveryStatus } from '#/modules/deliveries/db/schema'
import { deliveryDateFor } from '#/modules/deliveries/lib/delivery-date'
import {
  distanceKm,
  feeForDistance,
  isLatitude,
  isLongitude,
} from '#/modules/deliveries/lib/geo'
import {
  readDeliveryCutoff,
  readDeliveryEnabled,
  requireDeliveryEnabled,
} from '#/modules/deliveries/services/delivery-settings'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { orders } from '#/modules/orders/db/schema'
import { businessTimeZone, now } from '#/modules/orders/services/clock'
import {
  cancelOrder,
  deliverInTx,
  transition,
} from '#/modules/orders/services/order-actions'
import type { PickupResult } from '#/modules/orders/services/order-actions'
import { validateLines } from '#/modules/orders/services/order-quotes'
import type { OrderLineInput } from '#/modules/orders/services/order-quotes'
import { orderNotFound } from '#/modules/orders/services/order-reads'
import { notifyOrderClosed } from '#/modules/notifications/services/events'
import { flushPushSoon } from '#/modules/notifications/services/outbox'
import { notifyPlaced, placeOrderInTx } from '#/modules/orders/services/orders'
import { riders } from '#/modules/riders/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'
import type { StoreCustomer } from '#/modules/store/services/store-access'

type Executor = Pick<typeof db, 'select'>

export type DeliveryMeasure = {
  distanceKm: number
  /** Day the order would be delivered if placed now (YYYY-MM-DD). */
  deliveryDate: string
  /** Order cutoff, "HH:MM" warehouse local time. */
  cutoff: string
  /** Fee of the ring that reaches the customer; null beyond the last ring. */
  feeCents: number | null
  /** Reach of the last ring. */
  maxKm: number
}

const notOffered = () =>
  new AppError('conflict', 'Este almacén aún no ofrece reparto a domicilio.')

export const outOfRange = (km: number, maxKm: number) =>
  new AppError(
    'conflict',
    `Tu ubicación está a ${km} km del almacén y el reparto llega hasta ${maxKm} km.`,
  )

function requirePoint(latitude: number, longitude: number) {
  if (!isLatitude(latitude) || !isLongitude(longitude)) {
    throw new AppError('invalid', 'Tu ubicación no es válida.')
  }
}

/**
 * Distance from the warehouse to a point and the fee of its ring. The flag
 * must be on and the warehouse must have coordinates and at least one ring.
 */
export async function measureDelivery(
  executor: Executor,
  warehouseId: string,
  point: { latitude: number; longitude: number },
): Promise<DeliveryMeasure> {
  await requireDeliveryEnabled(executor)
  requirePoint(point.latitude, point.longitude)
  const warehouse = (
    await executor
      .select({
        latitude: warehouses.latitude,
        longitude: warehouses.longitude,
      })
      .from(warehouses)
      .where(eq(warehouses.id, warehouseId))
  ).at(0)
  if (!warehouse) throw new AppError('not_found', 'No encontramos ese almacén.')
  const rings = await executor
    .select({ maxKm: deliveryZones.maxKm, feeCents: deliveryZones.feeCents })
    .from(deliveryZones)
    .where(eq(deliveryZones.warehouseId, warehouseId))
  if (
    warehouse.latitude === null ||
    warehouse.longitude === null ||
    !rings.length
  ) {
    throw notOffered()
  }
  const km = distanceKm(
    { latitude: warehouse.latitude, longitude: warehouse.longitude },
    point,
  )
  const cutoff = await readDeliveryCutoff(executor)
  return {
    distanceKm: km,
    deliveryDate: deliveryDateFor(now(), cutoff, businessTimeZone),
    cutoff,
    feeCents: feeForDistance(rings, km),
    maxKm: Math.max(...rings.map((ring) => ring.maxKm)),
  }
}

/** The fee for a point, or a clear error when it is beyond the last ring. */
export async function quoteDeliveryFee(
  executor: Executor,
  warehouseId: string,
  point: { latitude: number; longitude: number },
) {
  const measure = await measureDelivery(executor, warehouseId, point)
  if (measure.feeCents === null) {
    throw outOfRange(measure.distanceKm, measure.maxKm)
  }
  return {
    distanceKm: measure.distanceKm,
    feeCents: measure.feeCents,
    deliveryDate: measure.deliveryDate,
  }
}

export type DeliveryOrderInput = {
  warehouseId: string
  lines: Array<OrderLineInput>
  notes?: string
  delivery: {
    address: string
    references: string
    phone: string
    latitude: number
    longitude: number
    /** Cash the customer will pay with; at least the order total when given. */
    cashTenderedCents?: number
  }
}

/**
 * Places a delivery order for the signed-in customer: reserves the lines like
 * a store order, adds the fee of the ring that reaches the address and stores
 * the delivery data, in one transaction.
 */
export async function placeDeliveryOrder(
  customer: StoreCustomer,
  input: DeliveryOrderInput,
): Promise<string> {
  await requireDeliveryEnabled()
  validateLines(input.lines)
  const { delivery } = input
  const address = delivery.address.trim()
  if (address.length < 5) {
    throw new AppError('invalid', 'Escribe la dirección de entrega.')
  }
  const placed = await db.transaction(async (tx) => {
    const {
      distanceKm: km,
      feeCents,
      deliveryDate,
    } = await quoteDeliveryFee(tx, input.warehouseId, delivery)
    const orderId = await placeOrderInTx(
      tx,
      { createdBy: customer.userId, source: 'store' },
      {
        warehouseId: input.warehouseId,
        customerId: customer.customerId,
        notes: input.notes,
        lines: input.lines,
      },
      { feeCents },
    )
    const [order] = await tx
      .select({ totalCents: orders.totalCents })
      .from(orders)
      .where(eq(orders.id, orderId))
    const tendered = delivery.cashTenderedCents
    if (tendered !== undefined && tendered < order.totalCents) {
      throw new AppError(
        'invalid',
        'El efectivo con el que pagarás no cubre el total del pedido.',
      )
    }
    await tx.insert(orderDeliveries).values({
      orderId,
      warehouseId: input.warehouseId,
      address,
      references: delivery.references.trim(),
      phone: delivery.phone,
      latitude: delivery.latitude,
      longitude: delivery.longitude,
      distanceKm: km,
      feeCents,
      cashTenderedCents: tendered ?? null,
      deliveryDate,
      createdAt: now(),
    })
    await notifyPlaced(tx, orderId)
    return orderId
  })
  flushPushSoon()
  return placed
}

export type DeliveryView = {
  orderId: string
  status: DeliveryStatus
  address: string
  references: string
  phone: string
  distanceKm: number
  feeCents: number
  cashTenderedCents: number | null
  /** Delivery day, YYYY-MM-DD (warehouse local time). */
  deliveryDate: string
  riderId: string | null
  riderName: string | null
  assignedAt: Date | null
  onTheWayAt: Date | null
  deliveredAt: Date | null
}

/** Delivery data of the given orders (those that have it), by order id. */
export async function readDeliveries(
  executor: Executor,
  orderIds: ReadonlyArray<string>,
): Promise<Map<string, DeliveryView>> {
  if (!orderIds.length) return new Map()
  const rows = await executor
    .select({
      orderId: orderDeliveries.orderId,
      status: orderDeliveries.status,
      address: orderDeliveries.address,
      references: orderDeliveries.references,
      phone: orderDeliveries.phone,
      distanceKm: orderDeliveries.distanceKm,
      feeCents: orderDeliveries.feeCents,
      cashTenderedCents: orderDeliveries.cashTenderedCents,
      deliveryDate: orderDeliveries.deliveryDate,
      riderId: orderDeliveries.riderId,
      riderName: riders.name,
      assignedAt: orderDeliveries.assignedAt,
      onTheWayAt: orderDeliveries.onTheWayAt,
      deliveredAt: orderDeliveries.deliveredAt,
    })
    .from(orderDeliveries)
    .leftJoin(riders, eq(riders.id, orderDeliveries.riderId))
    .where(inArray(orderDeliveries.orderId, [...orderIds]))
  return new Map(rows.map((row) => [row.orderId, row]))
}

export type CounterDelivery = DeliveryView & {
  customerName: string
  totalCents: number
  createdAt: Date
}

export type CounterDeliveries = {
  enabled: boolean
  deliveries: Array<CounterDelivery>
  riders: Array<{ id: string; name: string }>
}

/** Open deliveries of a warehouse (Pendiente / En camino), oldest first. Refuses with the flag off. */
export async function listWarehouseDeliveries(
  actor: Actor,
  warehouseId: string,
): Promise<Omit<CounterDeliveries, 'enabled'>> {
  authorize(actor, 'warehouse.operate', warehouseId)
  await requireDeliveryEnabled()
  const open = await db
    .select({
      orderId: orders.id,
      customerName: customers.name,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(
      and(
        eq(orders.warehouseId, warehouseId),
        eq(orders.fulfillment, 'delivery'),
        eq(orders.status, 'Reservado'),
      ),
    )
    .orderBy(asc(orders.createdAt), asc(orders.id))
  const views = await readDeliveries(
    db,
    open.map((row) => row.orderId),
  )
  return {
    deliveries: open.flatMap((row) => {
      const view = views.get(row.orderId)
      return view ? [{ ...view, ...row }] : []
    }),
    riders: await db
      .select({ id: riders.id, name: riders.name })
      .from(riders)
      .where(and(eq(riders.warehouseId, warehouseId), eq(riders.active, true)))
      .orderBy(asc(riders.name)),
  }
}

/** For the counter page: the panel's data, or null while the flag is off. */
export async function getCounterDeliveries(
  actor: Actor,
  warehouseId: string,
): Promise<CounterDeliveries | null> {
  if (!(await readDeliveryEnabled())) return null
  return {
    enabled: true,
    ...(await listWarehouseDeliveries(actor, warehouseId)),
  }
}

const operate = (actor: Actor) => (head: { warehouseId: string }) =>
  authorize(actor, 'warehouse.operate', head.warehouseId)

async function openDelivery(tx: Tx, orderId: string) {
  const delivery = (
    await tx
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderId))
      .for('update')
  ).at(0)
  if (!delivery) {
    throw new AppError('conflict', 'Este pedido no es a domicilio.')
  }
  return delivery
}

/** Assigns (or changes) the rider of a delivery that has not been delivered yet. */
export async function assignRider(
  actor: Actor,
  input: { orderId: string; riderId: string },
) {
  await requireDeliveryEnabled()
  return transition(
    operate(actor),
    input.orderId,
    ['Reservado'],
    'Solo se puede asignar repartidor a un pedido pendiente.',
    async (tx, order) => {
      await openDelivery(tx, order.id)
      const rider = (
        await tx
          .select({ warehouseId: riders.warehouseId, active: riders.active })
          .from(riders)
          .where(eq(riders.id, input.riderId))
      ).at(0)
      if (!rider || rider.warehouseId !== order.warehouseId) {
        throw new AppError('not_found', 'No encontramos a ese repartidor.')
      }
      if (!rider.active) {
        throw new AppError('conflict', 'Ese repartidor está inactivo.')
      }
      await tx
        .update(orderDeliveries)
        .set({ riderId: input.riderId, assignedAt: now() })
        .where(eq(orderDeliveries.orderId, order.id))
    },
  )
}

/** Pendiente → En camino; needs a rider. */
export async function markOnTheWay(actor: Actor, orderId: string) {
  await requireDeliveryEnabled()
  return transition(
    operate(actor),
    orderId,
    ['Reservado'],
    'Solo se puede enviar un pedido pendiente.',
    async (tx, order) => {
      const delivery = await openDelivery(tx, order.id)
      if (delivery.status !== 'Pendiente') {
        throw new AppError('conflict', 'Este pedido ya salió a reparto.')
      }
      if (!delivery.riderId) {
        throw new AppError(
          'conflict',
          'Asigna un repartidor antes de enviarlo.',
        )
      }
      await tx
        .update(orderDeliveries)
        .set({ status: 'En camino', onTheWayAt: now() })
        .where(eq(orderDeliveries.orderId, order.id))
    },
  )
}

/**
 * En camino → Entregado: the order closes as Recogido would. The cash the
 * customer declared (or the exact total) is charged into the warehouse's open
 * drawer through the pickup path, and the stock leaves the lots.
 */
export async function markDelivered(
  actor: Actor,
  orderId: string,
): Promise<PickupResult> {
  await requireDeliveryEnabled()
  let receipt: PickupResult['payment'] | undefined
  const detail = await transition(
    operate(actor),
    orderId,
    ['Reservado'],
    'Solo se puede entregar un pedido pendiente.',
    async (tx, order) => {
      const delivery = await openDelivery(tx, order.id)
      if (delivery.status !== 'En camino') {
        throw new AppError(
          'conflict',
          'Marca el pedido En camino antes de entregarlo.',
        )
      }
      receipt = await deliverInTx(
        tx,
        order,
        {
          terms: 'contado',
          tenderedCents: delivery.cashTenderedCents ?? order.totalCents,
        },
        actor.userId,
      )
      await tx
        .update(orderDeliveries)
        .set({ status: 'Entregado', deliveredAt: now() })
        .where(eq(orderDeliveries.orderId, order.id))
      // Delivered from Repartos: the plan stop of this order follows.
      await tx
        .update(deliveryPlanStops)
        .set({ status: 'Entregado', markedAt: now(), settledAt: now() })
        .where(
          and(
            eq(deliveryPlanStops.orderId, order.id),
            inArray(deliveryPlanStops.status, ['Pendiente', 'Entregado']),
          ),
        )
      await notifyOrderClosed(tx, order)
    },
  )
  return { ...detail, payment: receipt! }
}

/** Cancels a delivery order that has not been delivered; its stock is released. */
export async function cancelDelivery(actor: Actor, orderId: string) {
  await requireDeliveryEnabled()
  const head = (
    await db
      .select({
        warehouseId: orders.warehouseId,
        fulfillment: orders.fulfillment,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
  ).at(0)
  if (!head) throw orderNotFound()
  authorize(actor, 'warehouse.operate', head.warehouseId)
  if (head.fulfillment !== 'delivery') {
    throw new AppError('conflict', 'Este pedido no es a domicilio.')
  }
  return cancelOrder(actor, orderId)
}

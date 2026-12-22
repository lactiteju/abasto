/**
 * Customer-facing store backend: a public catalog read (published products,
 * list price, coarse availability) and the signed-in customer's reservation,
 * orders and cancellation. Everything returned here is a customer projection:
 * no lot codes, costs, creators or exact stock quantities.
 */
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { products } from '#/modules/catalog/db/schema'
import { computeQuotePreview } from '#/modules/counter/server/quote-preview'
import type { QuotePreview } from '#/modules/counter/server/quote-preview'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import {
  canCancelDelivery,
  cancelDeadline,
} from '#/modules/deliveries/lib/delivery-date'
import { readDeliveryCutoff } from '#/modules/deliveries/services/delivery-settings'
import { readDeliveries } from '#/modules/deliveries/services/deliveries'
import type { DeliveryView } from '#/modules/deliveries/services/deliveries'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import type { DeliveryOrderInput } from '#/modules/deliveries/services/deliveries'
import { orders } from '#/modules/orders/db/schema'
import type {
  OrderFulfillment,
  OrderSource,
  OrderStatus,
} from '#/modules/orders/db/schema'
import { businessTimeZone, now } from '#/modules/orders/services/clock'
import {
  lineListPrice,
  readSellableLots,
} from '#/modules/orders/services/order-allocation'
import { cancelOrderWith } from '#/modules/orders/services/order-actions'
import { orderNotFound, readOrder } from '#/modules/orders/services/order-reads'
import type { OrderDetail } from '#/modules/orders/services/order-reads'
import type { OrderLineInput } from '#/modules/orders/services/order-quotes'
import {
  requirePublished,
  reserveOrder,
} from '#/modules/orders/services/orders'
import { readWarehousePrices } from '#/modules/pricing/services/price-reads'
import type { StoreCustomer } from '#/modules/store/services/store-access'
import { warehouses } from '#/modules/warehouses/db/schema'

export type Availability = 'Disponible' | 'Pocas' | 'Agotado'
export type StoreWarehouse = {
  id: string
  name: string
  /** Null when not located; only to center maps. */
  point?: { lat: number; lng: number } | null
}
export type StorePresentation = {
  id: string
  name: string
  factor: number
  isDefault: boolean
  priceCents: number
  availability: Availability
}
export type StoreProduct = {
  id: string
  name: string
  brand: string
  description: string
  category: string
  imageUrl: string | null
  presentations: Array<StorePresentation>
}
export type StoreOrderStatus = OrderStatus
/** What the customer sees of a delivery: no coordinates, no rider id. */
export type StoreDelivery = {
  status: DeliveryView['status']
  address: string
  references: string
  phone: string
  feeCents: number
  distanceKm: number
  cashTenderedCents: number | null
  /** Delivery day, YYYY-MM-DD. */
  deliveryDate: string
  /** The customer can cancel until this instant (cutoff of the day before delivery). */
  cancelableUntil: Date
  riderName: string | null
  assignedAt: Date | null
  onTheWayAt: Date | null
  deliveredAt: Date | null
}
export type StoreOrder = {
  id: string
  warehouseId: string
  warehouseName: string
  status: StoreOrderStatus
  fulfillment: OrderFulfillment
  /** Present for delivery orders only. */
  delivery: StoreDelivery | null
  totalCents: number
  notes: string
  createdAt: Date
  expiresAt: Date
  pickedUpAt: Date | null
  lines: Array<{
    id: string
    productName: string
    imageUrl: string | null
    presentationId: string
    presentationName: string
    quantity: number
    unitPriceCents: number
    lineTotalCents: number
  }>
}
export type StoreCartInput = {
  warehouseId: string
  lines: Array<OrderLineInput>
}

/** Presentations left: none → Agotado, a handful → Pocas, else Disponible. */
const FEW_LEFT = 5
export const availabilityOf = (units: number): Availability =>
  units < 1 ? 'Agotado' : units <= FEW_LEFT ? 'Pocas' : 'Disponible'

/**
 * Warehouses a customer can pick up from, by name: only those with at least
 * one published product that has a price and stock to sell. A warehouse that
 * is new, unpriced or sold out is not offered.
 */
export async function listStoreWarehouses(): Promise<Array<StoreWarehouse>> {
  const rows = await db
    .select({
      id: warehouses.id,
      name: warehouses.name,
      isDefault: warehouses.isDefault,
      latitude: warehouses.latitude,
      longitude: warehouses.longitude,
    })
    .from(warehouses)
  // Independent reads on the pool (no shared transaction), so they can overlap.
  const sellable = await Promise.all(
    rows.map(async (warehouse) => {
      const catalog = await getStoreCatalog(warehouse.id)
      return catalog.some((product) =>
        product.presentations.some(
          ({ availability }) => availability !== 'Agotado',
        ),
      )
    }),
  )
  return rows
    .filter((_, index) => sellable[index])
    .sort(
      (a, b) =>
        Number(b.isDefault) - Number(a.isDefault) ||
        a.name.localeCompare(b.name, 'es'),
    )
    .map(({ id, name, latitude, longitude }) => ({
      id,
      name,
      point:
        latitude === null || longitude === null
          ? null
          : { lat: latitude, lng: longitude },
    }))
}

/**
 * Published products with at least one priced active presentation in the
 * warehouse. A default presentation shows the sale price of the lot an order
 * would take (the same FIFO rule as the quote).
 */
export async function getStoreCatalog(
  warehouseId: string,
): Promise<Array<StoreProduct>> {
  const prices = await readWarehousePrices(db, warehouseId)
  const priced = prices.filter((row) => row.priceCents !== null)
  const productIds = [...new Set(priced.map((row) => row.productId))]
  if (!productIds.length) return []
  const details = new Map(
    (
      await db
        .select({
          id: products.id,
          brand: products.brand,
          description: products.description,
          imageUrl: products.imageUrl,
        })
        .from(products)
        .where(
          and(
            inArray(products.id, productIds),
            eq(products.published, true),
            isNull(products.archivedAt),
          ),
        )
    ).map((row) => [row.id, row]),
  )
  const lots = await readSellableLots(db, warehouseId, [...details.keys()], {
    lock: false,
  })
  const freeOf = (productId: string) =>
    lots
      .filter((lot) => lot.productId === productId)
      .reduce((sum, lot) => sum + lot.onHand - lot.reserved, 0)
  const catalog = new Map<string, StoreProduct>()
  for (const row of priced) {
    const detail = details.get(row.productId)
    if (!detail) continue
    const product = catalog.get(row.productId) ?? {
      id: row.productId,
      name: row.productName,
      brand: detail.brand,
      description: detail.description,
      category: row.category,
      imageUrl: detail.imageUrl,
      presentations: [],
    }
    const priceCents = row.isDefault
      ? lineListPrice({
          standardPriceCents: row.priceCents,
        })
      : row.priceCents
    product.presentations.push({
      id: row.presentationId,
      name: row.presentationName,
      factor: row.factor,
      isDefault: row.isDefault,
      priceCents: priceCents!,
      availability: availabilityOf(
        Math.floor(freeOf(row.productId) / row.factor),
      ),
    })
    catalog.set(row.productId, product)
  }
  return [...catalog.values()]
}

/** Read-only price of a cart with the customer's own commercial rules. */
export type StoreQuotePreview = {
  lines: Array<
    Omit<QuotePreview['lines'][number], 'rule'> & {
      rule: {
        minQuantity: number
        discountBps: number | null
        priceCents: number | null
      } | null
    }
  >
  totalCents: number
}

export async function previewStoreCart(
  customer: StoreCustomer,
  input: StoreCartInput,
): Promise<StoreQuotePreview> {
  await requirePublished(db, input.lines)
  const preview = await computeQuotePreview({
    warehouseId: input.warehouseId,
    customerId: customer.customerId,
    lines: input.lines,
  })
  return {
    totalCents: preview.totalCents,
    lines: preview.lines.map(({ rule, ...line }) => ({
      ...line,
      // The stored rule row carries internal ids the store must not see.
      rule: rule && {
        minQuantity: rule.minQuantity,
        discountBps: rule.discountBps,
        priceCents: rule.priceCents,
      },
    })),
  }
}

/** Reserves the cart (apartado) for the signed-in customer. No payment. */
export async function placeStoreOrder(
  customer: StoreCustomer,
  input: StoreCartInput & { notes?: string },
): Promise<StoreOrder> {
  const detail = await reserveOrder(
    { createdBy: customer.userId, source: 'store' },
    { ...input, customerId: customer.customerId },
  )
  return toStoreOrder(detail, await headOf(detail.id))
}

/**
 * Reserves the cart for home delivery (flag-gated): the zone fee joins the
 * total and the order does not expire. Cash goes to the rider.
 */
export async function placeStoreDeliveryOrder(
  customer: StoreCustomer,
  input: DeliveryOrderInput,
): Promise<StoreOrder> {
  const orderId = await placeDeliveryOrder(customer, input)
  return toStoreOrder(await readOrder(db, orderId), await headOf(orderId))
}

/** The customer's own orders, newest first. */
export async function listMyOrders(
  customer: StoreCustomer,
): Promise<Array<StoreOrder>> {
  const heads = await db
    .select({
      id: orders.id,
      source: orders.source,
      warehouseName: warehouses.name,
    })
    .from(orders)
    .innerJoin(warehouses, eq(warehouses.id, orders.warehouseId))
    .where(eq(orders.customerId, customer.customerId))
    .orderBy(desc(orders.createdAt), desc(orders.id))
  const deliveries = await readDeliveries(
    db,
    heads.map((head) => head.id),
  )
  const cutoff = await readDeliveryCutoff()
  const result: Array<StoreOrder> = []
  for (const head of heads) {
    result.push(
      toStoreOrder(await readOrder(db, head.id), {
        ...head,
        delivery: deliveries.get(head.id) ?? null,
        cutoff,
      }),
    )
  }
  return result
}

/** Cancels an own order while it is Reservado, releasing its stock. */
export async function cancelMyOrder(
  customer: StoreCustomer,
  orderId: string,
): Promise<StoreOrder> {
  const detail = await cancelOrderWith(
    (head) => {
      if (head.customerId !== customer.customerId) throw orderNotFound()
    },
    orderId,
    ['Reservado'],
    'Tu pedido ya no está reservado. Comunícate con el almacén.',
    async (tx, order) => {
      if (order.fulfillment !== 'delivery') return
      const [delivery] = await tx
        .select({
          status: orderDeliveries.status,
          deliveryDate: orderDeliveries.deliveryDate,
        })
        .from(orderDeliveries)
        .where(eq(orderDeliveries.orderId, order.id))
      if (delivery.status !== 'Pendiente') {
        throw new AppError(
          'conflict',
          'Tu pedido ya salió a reparto. Comunícate con el almacén.',
        )
      }
      const cutoff = await readDeliveryCutoff(tx)
      if (
        !canCancelDelivery(
          now(),
          delivery.deliveryDate,
          cutoff,
          businessTimeZone,
        )
      ) {
        throw new AppError(
          'conflict',
          'Ya pasó la hora límite para cancelar tu pedido. Comunícate con el almacén.',
        )
      }
    },
  )
  return toStoreOrder(detail, await headOf(detail.id))
}

type OrderHead = {
  source: OrderSource
  warehouseName: string
  delivery: DeliveryView | null
  /** Order cutoff ("HH:MM"), to derive the cancel window. */
  cutoff: string
}

async function headOf(orderId: string): Promise<OrderHead> {
  const row = (
    await db
      .select({ source: orders.source, warehouseName: warehouses.name })
      .from(orders)
      .innerJoin(warehouses, eq(warehouses.id, orders.warehouseId))
      .where(eq(orders.id, orderId))
  ).at(0)
  if (!row) throw orderNotFound()
  return {
    ...row,
    delivery: (await readDeliveries(db, [orderId])).get(orderId) ?? null,
    cutoff: await readDeliveryCutoff(),
  }
}

/** Customer projection of an order; an overdue reservation reads as Vencido. */
function toStoreOrder(detail: OrderDetail, head: OrderHead): StoreOrder {
  const overdue =
    detail.status === 'Reservado' &&
    detail.fulfillment === 'pickup' &&
    detail.expiresAt.getTime() <= now().getTime()
  return {
    id: detail.id,
    warehouseId: detail.warehouseId,
    warehouseName: head.warehouseName,
    status: overdue ? 'Vencido' : detail.status,
    fulfillment: detail.fulfillment,
    delivery: head.delivery && {
      status: head.delivery.status,
      address: head.delivery.address,
      references: head.delivery.references,
      phone: head.delivery.phone,
      feeCents: head.delivery.feeCents,
      distanceKm: head.delivery.distanceKm,
      cashTenderedCents: head.delivery.cashTenderedCents,
      deliveryDate: head.delivery.deliveryDate,
      cancelableUntil: cancelDeadline(
        head.delivery.deliveryDate,
        head.cutoff,
        businessTimeZone,
      ),
      riderName: head.delivery.riderName,
      assignedAt: head.delivery.assignedAt,
      onTheWayAt: head.delivery.onTheWayAt,
      deliveredAt: head.delivery.deliveredAt,
    },
    totalCents: detail.totalCents,
    // Notes on counter orders are written by staff and stay internal.
    notes: head.source === 'store' ? detail.notes : '',
    createdAt: detail.createdAt,
    expiresAt: detail.expiresAt,
    pickedUpAt: detail.status === 'Recogido' ? detail.closedAt : null,
    lines: [...detail.lines]
      .sort(
        (a, b) =>
          a.productName.localeCompare(b.productName, 'es') ||
          b.factor - a.factor,
      )
      .map((line) => ({
        id: line.id,
        productName: line.productName,
        imageUrl: line.imageUrl,
        presentationId: line.presentationId,
        presentationName: line.presentationName,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        lineTotalCents: line.lineTotalCents,
      })),
  }
}

import { sql } from 'drizzle-orm'
import {
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { orders } from '#/modules/orders/db/schema'
import { riders } from '#/modules/riders/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

export const deliveryStatuses = [
  'Pendiente',
  'En camino',
  'Entregado',
  'Cancelado',
] as const
export type DeliveryStatus = (typeof deliveryStatuses)[number]

/**
 * A distance ring around a warehouse: customers up to `maxKm` away (straight
 * line) pay `feeCents`. The smallest ring that reaches the customer applies;
 * beyond the last ring there is no delivery.
 */
export const deliveryZones = pgTable(
  'delivery_zones',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    maxKm: doublePrecision('max_km').notNull(),
    feeCents: integer('fee_cents').notNull(),
  },
  (table) => [
    check('delivery_zones_max_km_min', sql`${table.maxKm} > 0`),
    check('delivery_zones_fee_min', sql`${table.feeCents} >= 0`),
    uniqueIndex('delivery_zones_warehouse_km_unique').on(
      table.warehouseId,
      table.maxKm,
    ),
  ],
)

/** Delivery data of an order placed with fulfillment `delivery` (1-1). */
export const orderDeliveries = pgTable(
  'order_deliveries',
  {
    orderId: uuid('order_id')
      .primaryKey()
      .references(() => orders.id),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    address: text('address').notNull(),
    references: text('references').notNull().default(''),
    phone: text('phone').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    distanceKm: doublePrecision('distance_km').notNull(),
    /** Fee frozen when the order was placed; already part of the order total. */
    feeCents: integer('fee_cents').notNull(),
    /** What the customer says they will pay with ("¿Con cuánto pagarás?"). */
    cashTenderedCents: integer('cash_tendered_cents'),
    riderId: uuid('rider_id').references(() => riders.id),
    /** Calendar day (warehouse local time) the order is delivered; the server decides it at order time. */
    deliveryDate: date('delivery_date').notNull(),
    status: text('status', { enum: deliveryStatuses })
      .notNull()
      .default('Pendiente'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    assignedAt: timestamp('assigned_at'),
    onTheWayAt: timestamp('on_the_way_at'),
    deliveredAt: timestamp('delivered_at'),
  },
  (table) => [
    check(
      'order_deliveries_status_check',
      sql`${table.status} in ('Pendiente', 'En camino', 'Entregado', 'Cancelado')`,
    ),
    check('order_deliveries_fee_min', sql`${table.feeCents} >= 0`),
    check(
      'order_deliveries_tendered_min',
      sql`${table.cashTenderedCents} is null or ${table.cashTenderedCents} > 0`,
    ),
    index('order_deliveries_warehouse_status_idx').on(
      table.warehouseId,
      table.status,
    ),
    index('order_deliveries_warehouse_date_idx').on(
      table.warehouseId,
      table.deliveryDate,
    ),
  ],
)

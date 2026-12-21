import { sql } from 'drizzle-orm'
import {
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from '#/db/auth-schema'
import { orders } from '#/modules/orders/db/schema'
import { riderAssignments, riders } from '#/modules/riders/db/schema'
import type { StoredGeometry } from '#/modules/routes/db/schema'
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
    /** Staff reviewed the products (stock checked, total exact): the order can leave with a rider. */
    readyAt: timestamp('ready_at'),
    readyBy: text('ready_by').references(() => user.id),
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
      'order_deliveries_ready_consistent',
      sql`(${table.readyAt} is null) = (${table.readyBy} is null)`,
    ),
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

export const deliveryPlanStatuses = ['Borrador', 'Confirmado'] as const
export type DeliveryPlanStatus = (typeof deliveryPlanStatuses)[number]

export const planStopStatuses = [
  'Pendiente',
  'Entregado',
  'No entregado',
] as const
export type PlanStopStatus = (typeof planStopStatuses)[number]

export const stopResolutions = ['Reprogramado', 'Cancelado'] as const
export type StopResolution = (typeof stopResolutions)[number]

/** The day's delivery plan of a warehouse: who takes which orders, in what order. */
export const deliveryPlans = pgTable(
  'delivery_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    /** Calendar day (warehouse local time) the plan delivers. */
    deliveryDate: date('delivery_date').notNull(),
    status: text('status', { enum: deliveryPlanStatuses })
      .notNull()
      .default('Borrador'),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    confirmedAt: timestamp('confirmed_at'),
  },
  (table) => [
    check(
      'delivery_plans_status_check',
      sql`${table.status} in ('Borrador', 'Confirmado')`,
    ),
    check(
      'delivery_plans_confirmed_consistent',
      sql`(${table.status} = 'Confirmado') = (${table.confirmedAt} is not null)`,
    ),
    uniqueIndex('delivery_plans_warehouse_date_unique').on(
      table.warehouseId,
      table.deliveryDate,
    ),
  ],
)

/** One rider's outing inside a plan, with the stored round-trip path. */
export const deliveryPlanRuns = pgTable(
  'delivery_plan_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => deliveryPlans.id, { onDelete: 'cascade' }),
    riderId: uuid('rider_id')
      .notNull()
      .references(() => riders.id),
    /** Line color on the map: one of the routes palette. */
    color: text('color').notNull(),
    /** Load of the outing, only when staff added extra free stock at confirmation. */
    riderAssignmentId: uuid('rider_assignment_id').references(
      () => riderAssignments.id,
    ),
    geometry: jsonb('geometry').$type<StoredGeometry>(),
    distanceKm: doublePrecision('distance_km'),
    durationMin: doublePrecision('duration_min'),
    computedAt: timestamp('computed_at'),
  },
  (table) => [
    check(
      'delivery_plan_runs_path_consistent',
      sql`(${table.geometry} is null) = (${table.computedAt} is null) and (${table.geometry} is null) = (${table.distanceKm} is null) and (${table.geometry} is null) = (${table.durationMin} is null)`,
    ),
    uniqueIndex('delivery_plan_runs_plan_rider_unique').on(
      table.planId,
      table.riderId,
    ),
  ],
)

/** A delivery order inside a run; each order is in at most one plan. */
export const deliveryPlanStops = pgTable(
  'delivery_plan_stops',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => deliveryPlanRuns.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orderDeliveries.orderId),
    /** 0-based visiting order within the run. */
    position: integer('position').notNull(),
    status: text('status', { enum: planStopStatuses })
      .notNull()
      .default('Pendiente'),
    /** Why the order was not delivered. */
    reason: text('reason'),
    /** Cash the rider says they collected (a declaration, not a till entry). */
    cashReportedCents: integer('cash_reported_cents'),
    markedAt: timestamp('marked_at'),
    /** Client id of the mark (idempotency: the same id replays the same result). */
    markId: text('mark_id'),
    /** How a failed stop ended: rescheduled to another day or cancelled with its stock back. */
    resolution: text('resolution', { enum: stopResolutions }),
    /** When the delivered order's cash and stock were posted; null while the drawer was closed. */
    settledAt: timestamp('settled_at'),
  },
  (table) => [
    check('delivery_plan_stops_position_min', sql`${table.position} >= 0`),
    check(
      'delivery_plan_stops_status_check',
      sql`${table.status} in ('Pendiente', 'Entregado', 'No entregado')`,
    ),
    check(
      'delivery_plan_stops_cash_min',
      sql`${table.cashReportedCents} is null or ${table.cashReportedCents} >= 0`,
    ),
    check(
      'delivery_plan_stops_resolution_check',
      sql`${table.resolution} is null or ${table.resolution} in ('Reprogramado', 'Cancelado')`,
    ),
    // A rescheduled order may join a later plan: only live stops are unique.
    uniqueIndex('delivery_plan_stops_order_unique')
      .on(table.orderId)
      .where(sql`${table.status} <> 'No entregado'`),
    index('delivery_plan_stops_run_idx').on(table.runId, table.position),
  ],
)

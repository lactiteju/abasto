import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { user } from '#/db/auth-schema'
import { presentations, products } from '#/modules/catalog/db/schema'
import { cashMovements } from '#/modules/cash/db/schema'
import { customers } from '#/modules/customers/db/schema'
import { lots } from '#/modules/inventory/db/schema'
import { routePoints, routes } from '#/modules/routes/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

export const assignmentStatuses = ['En ruta', 'Liquidada', 'Cancelada'] as const
export type AssignmentStatus = (typeof assignmentStatuses)[number]

/** A delivery rider of one warehouse: a plain catalog entry, not a user or customer. */
export const riders = pgTable(
  'riders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    name: text('name').notNull(),
    /** Ten digits, or null. */
    phone: text('phone'),
    active: boolean('active').notNull().default(true),
    /** Login of the rider for the mobile app (role `rider`); null until access is granted. */
    userId: text('user_id')
      .unique()
      .references(() => user.id),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    check('riders_name_not_blank', sql`length(btrim(${table.name})) > 0`),
    uniqueIndex('riders_warehouse_name_unique').on(
      table.warehouseId,
      sql`lower(${table.name})`,
    ),
  ],
)

/** Stock handed to a rider for the day; settled (or cancelled) exactly once. */
export const riderAssignments = pgTable(
  'rider_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    riderId: uuid('rider_id')
      .notNull()
      .references(() => riders.id),
    status: text('status', { enum: assignmentStatuses }).notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    /** Who settled or cancelled it, and when. */
    closedBy: text('closed_by').references(() => user.id),
    closedAt: timestamp('closed_at'),
    /** Value of the sold units at the frozen prices; set at settlement. */
    expectedCents: integer('expected_cents'),
    /** Cash the rider handed in; set at settlement. */
    deliveredCents: integer('delivered_cents'),
    /** Delivered − expected: negative is a shortage, positive a surplus. */
    differenceCents: integer('difference_cents'),
    /** The `sale` drawer movement at the sold value (none when nothing was sold). */
    cashMovementId: uuid('cash_movement_id').references(() => cashMovements.id),
    /** The `rider_difference` drawer movement for a shortage or surplus (none when it matched). */
    differenceMovementId: uuid('difference_movement_id').references(
      () => cashMovements.id,
    ),
    /** Route the rider follows with this load, if any (annotation only). */
    routeId: uuid('route_id').references((): AnyPgColumn => routes.id),
  },
  (table) => [
    check(
      'rider_assignments_status_check',
      sql`${table.status} in ('En ruta', 'Liquidada', 'Cancelada')`,
    ),
    check(
      'rider_assignments_closing_consistent',
      sql`(${table.status} = 'En ruta') = (${table.closedAt} is null and ${table.closedBy} is null)`,
    ),
    check(
      'rider_assignments_settlement_consistent',
      sql`(${table.status} = 'Liquidada') = (${table.expectedCents} is not null and ${table.deliveredCents} is not null and ${table.differenceCents} is not null)`,
    ),
    check(
      'rider_assignments_amounts_min',
      sql`(${table.expectedCents} is null or ${table.expectedCents} >= 0) and (${table.deliveredCents} is null or ${table.deliveredCents} >= 0)`,
    ),
    uniqueIndex('rider_assignments_one_open_per_rider')
      .on(table.riderId)
      .where(sql`${table.status} = 'En ruta'`),
    index('rider_assignments_warehouse_idx').on(
      table.warehouseId,
      table.status,
      table.createdAt,
    ),
  ],
)

export const riderAssignmentLines = pgTable(
  'rider_assignment_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => riderAssignments.id),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    /** Units per box when assigned; boxes = assigned / boxFactor for display. */
    boxFactor: integer('box_factor').notNull(),
    /** Base units handed out. */
    assignedQuantity: integer('assigned_quantity').notNull(),
    /** Base units that came back; null until settled. */
    leftoverQuantity: integer('leftover_quantity'),
    /**
     * Route pay per box (cents) frozen from the product when the line was
     * created, so later catalog edits never rewrite the history.
     */
    routePayCents: integer('route_pay_cents').notNull().default(0),
  },
  (table) => [
    check('rider_lines_route_pay_min', sql`${table.routePayCents} >= 0`),
    check('rider_lines_assigned_min', sql`${table.assignedQuantity} > 0`),
    check('rider_lines_box_factor_min', sql`${table.boxFactor} > 0`),
    check(
      'rider_lines_leftover_range',
      sql`${table.leftoverQuantity} is null or (${table.leftoverQuantity} >= 0 and ${table.leftoverQuantity} <= ${table.assignedQuantity})`,
    ),
    index('rider_lines_assignment_idx').on(table.assignmentId),
  ],
)

/** Lot units held by one line, with the price frozen when they were assigned. */
export const riderAllocations = pgTable(
  'rider_allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lineId: uuid('line_id')
      .notNull()
      .references(() => riderAssignmentLines.id),
    lotId: uuid('lot_id')
      .notNull()
      .references(() => lots.id),
    /** Base units reserved from the lot. */
    quantity: integer('quantity').notNull(),
    /** Frozen sale price of one default presentation (box) of this lot. */
    priceCents: integer('price_cents').notNull(),
    /** Base units in that default presentation. */
    priceFactor: integer('price_factor').notNull(),
    /**
     * Frozen warehouse price of one loose piece (base unit); null when the
     * product had no own piece price (or rows from before it was frozen), in
     * which case loose pieces are charged at the prorated box price.
     */
    pieceCents: integer('piece_cents'),
    /** Units given back to the lot; null until settled. */
    leftoverQuantity: integer('leftover_quantity'),
    /** Units sold (quantity − leftover − scrap); null until settled. */
    soldQuantity: integer('sold_quantity'),
    /** Damaged units (merma): neither sold nor returned; null until settled. */
    scrapQuantity: integer('scrap_quantity'),
  },
  (table) => [
    check('rider_allocations_quantity_min', sql`${table.quantity} > 0`),
    check('rider_allocations_price_min', sql`${table.priceCents} > 0`),
    check('rider_allocations_factor_min', sql`${table.priceFactor} > 0`),
    check(
      'rider_allocations_piece_min',
      sql`${table.pieceCents} is null or ${table.pieceCents} > 0`,
    ),
    check(
      'rider_allocations_settlement_range',
      sql`(${table.leftoverQuantity} is null and ${table.soldQuantity} is null and ${table.scrapQuantity} is null) or (${table.leftoverQuantity} >= 0 and ${table.soldQuantity} >= 0 and ${table.scrapQuantity} >= 0 and ${table.leftoverQuantity} + ${table.soldQuantity} + ${table.scrapQuantity} = ${table.quantity})`,
    ),
    index('rider_allocations_line_idx').on(table.lineId),
    index('rider_allocations_lot_idx').on(table.lotId),
  ],
)

/** A route point the rider marked visited during an assignment (model A). */
export const routePointVisits = pgTable(
  'route_point_visits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => riderAssignments.id),
    pointId: uuid('point_id')
      .notNull()
      .references(() => routePoints.id, { onDelete: 'cascade' }),
    /** When the rider visited it (client time from the offline queue, capped at server time). */
    visitedAt: timestamp('visited_at').notNull(),
    /** Client id of the mark (idempotency). */
    markId: text('mark_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('route_point_visits_assignment_point_unique').on(
      table.assignmentId,
      table.pointId,
    ),
  ],
)

/** GPS fixes a rider uploads during an active outing; kept 7 days. */
export const riderLocations = pgTable(
  'rider_locations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    riderId: uuid('rider_id')
      .notNull()
      .references(() => riders.id),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    /** Horizontal accuracy in meters, when the device reports it. */
    accuracy: doublePrecision('accuracy'),
    recordedAt: timestamp('recorded_at').notNull(),
    receivedAt: timestamp('received_at').defaultNow().notNull(),
  },
  (table) => [
    check(
      'rider_locations_coordinates_range',
      sql`${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180`,
    ),
    index('rider_locations_rider_recorded_idx').on(
      table.riderId,
      table.recordedAt,
    ),
  ],
)

/**
 * A sale the rider declared on the way (model A), linked to the open
 * assignment. It never posts cash or moves stock: the settlement stays the
 * only place where both happen; sales only prefill it.
 */
export const riderSales = pgTable(
  'rider_sales',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => riderAssignments.id),
    riderId: uuid('rider_id')
      .notNull()
      .references(() => riders.id),
    /** Customer of the warehouse; null is «Público general». */
    customerId: uuid('customer_id').references(() => customers.id),
    /** Client id of the sale (idempotency, per rider). */
    saleKey: text('sale_key').notNull(),
    /** When the rider made it (client time from the offline queue, capped at server time). */
    soldAt: timestamp('sold_at').notNull(),
    totalCents: integer('total_cents').notNull(),
    cashReceivedCents: integer('cash_received_cents').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    check('rider_sales_total_min', sql`${table.totalCents} > 0`),
    check(
      'rider_sales_cash_covers_total',
      sql`${table.cashReceivedCents} >= ${table.totalCents}`,
    ),
    uniqueIndex('rider_sales_rider_key_unique').on(
      table.riderId,
      table.saleKey,
    ),
    index('rider_sales_assignment_idx').on(table.assignmentId, table.soldAt),
  ],
)

export const riderSaleLines = pgTable(
  'rider_sale_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => riderSales.id),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    presentationId: uuid('presentation_id')
      .notNull()
      .references(() => presentations.id),
    /** Quantity in the sold presentation. */
    quantity: integer('quantity').notNull(),
    /** Base units: quantity × presentation factor (what leaves the load). */
    baseQuantity: integer('base_quantity').notNull(),
    /** Route list price of one presentation when sold. */
    listPriceCents: integer('list_price_cents').notNull(),
    /** Frozen unit price after the customer's rules. */
    unitPriceCents: integer('unit_price_cents').notNull(),
    lineCents: integer('line_cents').notNull(),
  },
  (table) => [
    check('rider_sale_lines_quantity_min', sql`${table.quantity} > 0`),
    check('rider_sale_lines_base_min', sql`${table.baseQuantity} > 0`),
    check('rider_sale_lines_prices_min', sql`${table.unitPriceCents} > 0`),
    index('rider_sale_lines_sale_idx').on(table.saleId),
    index('rider_sale_lines_product_idx').on(table.productId),
  ],
)

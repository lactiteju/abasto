import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from '#/db/auth-schema'
import { presentations, products } from '#/modules/catalog/db/schema'
import { customers } from '#/modules/customers/db/schema'
import { orderLines, orders } from '#/modules/orders/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

export const incidentTypes = [
  'Dañado',
  'Faltante',
  'Producto equivocado',
] as const
export type IncidentType = (typeof incidentTypes)[number]
export const incidentResolutions = ['Reposición', 'Solo registro'] as const
export type IncidentResolution = (typeof incidentResolutions)[number]

/** A customer's same-day claim about one picked-up order line. */
export const incidents = pgTable(
  'incidents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    orderLineId: uuid('order_line_id')
      .notNull()
      .references(() => orderLines.id),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    presentationId: uuid('presentation_id')
      .notNull()
      .references(() => presentations.id),
    /** Kept next to the order so a warehouse lists its incidents without joins. */
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    type: text('type', { enum: incidentTypes }).notNull(),
    /** Units of the line's presentation. */
    quantity: integer('quantity').notNull(),
    description: text('description').notNull().default(''),
    /** Object-storage key of the evidence photo. */
    photoKey: text('photo_key').notNull(),
    status: text('status').notNull().default('Abierta'),
    resolution: text('resolution', { enum: incidentResolutions }),
    resolutionNote: text('resolution_note'),
    resolvedBy: text('resolved_by').references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (table) => [
    check('incidents_quantity_min', sql`${table.quantity} > 0`),
    check(
      'incidents_type_check',
      sql`${table.type} in ('Dañado', 'Faltante', 'Producto equivocado')`,
    ),
    check(
      'incidents_status_check',
      sql`${table.status} in ('Abierta', 'Resuelta')`,
    ),
    check(
      'incidents_resolution_check',
      sql`${table.resolution} is null or ${table.resolution} in ('Reposición', 'Solo registro')`,
    ),
    index('incidents_warehouse_status_idx').on(table.warehouseId, table.status),
    index('incidents_customer_idx').on(table.customerId),
    // One open incident per order line (also guards concurrent submits).
    uniqueIndex('incidents_open_line')
      .on(table.orderLineId)
      .where(sql`${table.status} = 'Abierta'`),
  ],
)

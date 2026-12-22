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
import { user } from '#/db/auth-schema'
import { presentations } from '#/modules/catalog/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

/** Customers (authorized distributors) of one warehouse; they always pay cash. */
export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    contact: text('contact').notNull().default(''),
    phone: text('phone').notNull().default(''),
    addresses: text('addresses')
      .array()
      .notNull()
      .default(sql`'{}'`),
    notes: text('notes').notNull().default(''),
    active: boolean('active').notNull().default(true),
    /** The warehouse that owns this customer: only its users see them. */
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    /** Store sign-in account (role `customer`) the owner created, if any. */
    userId: text('user_id')
      .unique('customers_user_id_unique')
      .references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('customers_name_unique').on(sql`lower(${table.name})`),
    index('customers_warehouse_idx').on(table.warehouseId),
  ],
)

/**
 * Branches of a customer: the source of truth of its addresses.
 * `customers.addresses` mirrors them in `position` order (see branch-sync).
 */
export const customerBranches = pgTable(
  'customer_branches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    address: text('address').notNull(),
    /** Free text; empty when unknown. */
    hours: text('hours').notNull().default(''),
    /** The pin the customer marked on the map; both set or both null. */
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    /** Exterior photo; keys under `branches/` belong to the branch. */
    photoKey: text('photo_key'),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('customer_branches_customer_idx').on(table.customerId),
    check(
      'customer_branches_location_pair',
      sql`(${table.latitude} is null and ${table.longitude} is null) or (${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180 and ${table.latitude} is not null and ${table.longitude} is not null)`,
    ),
  ],
)

/**
 * Commercial rule per (customer, presentation): from `minQuantity` presentations,
 * either a discount in basis points or a fixed unit price in cents.
 */
export const customerCommercialRules = pgTable(
  'customer_commercial_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    presentationId: uuid('presentation_id')
      .notNull()
      .references(() => presentations.id),
    minQuantity: integer('min_quantity').notNull(),
    discountBps: integer('discount_bps'),
    priceCents: integer('price_cents'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('customer_commercial_rules_tier_unique').on(
      table.customerId,
      table.presentationId,
      table.minQuantity,
    ),
    check('customer_rules_min_quantity', sql`${table.minQuantity} >= 1`),
    check(
      'customer_rules_one_kind',
      sql`(${table.discountBps} is not null) <> (${table.priceCents} is not null)`,
    ),
    check(
      'customer_rules_discount_range',
      sql`${table.discountBps} is null or ${table.discountBps} between 1 and 10000`,
    ),
    check(
      'customer_rules_price_min',
      sql`${table.priceCents} is null or ${table.priceCents} > 0`,
    ),
  ],
)

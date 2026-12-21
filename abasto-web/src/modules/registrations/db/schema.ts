import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from '#/db/auth-schema'
import { customers } from '#/modules/customers/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

/**
 * A business asking from the app to become a customer of one warehouse.
 * The row id doubles as the unguessable token the app keeps to read its status.
 */
export const registrationRequests = pgTable(
  'registration_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessName: text('business_name').notNull(),
    contactName: text('contact_name').notNull(),
    /** Digits only. */
    phone: text('phone').notNull(),
    email: text('email').notNull(),
    address: text('address').notNull(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    /** Object-storage key of the facade photo. */
    photoKey: text('photo_key').notNull(),
    status: text('status').notNull().default('Pendiente'),
    reviewedBy: text('reviewed_by').references(() => user.id),
    reason: text('reason'),
    /** The customer created on approval. */
    customerId: uuid('customer_id').references(() => customers.id),
    /** Expo push token, filled by the app so it can be told the outcome. */
    pushToken: text('push_token'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    reviewedAt: timestamp('reviewed_at'),
  },
  (table) => [
    check(
      'registration_requests_status',
      sql`${table.status} in ('Pendiente', 'Aprobada', 'Rechazada')`,
    ),
    index('registration_requests_warehouse_idx').on(
      table.warehouseId,
      table.status,
    ),
    // One open request per contact and warehouse (also guards concurrent submits).
    uniqueIndex('registration_requests_pending_email')
      .on(table.warehouseId, sql`lower(${table.email})`)
      .where(sql`${table.status} = 'Pendiente'`),
    uniqueIndex('registration_requests_pending_phone')
      .on(table.warehouseId, table.phone)
      .where(sql`${table.status} = 'Pendiente'`),
  ],
)

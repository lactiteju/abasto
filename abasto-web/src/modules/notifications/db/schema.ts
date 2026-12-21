import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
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
import { registrationRequests } from '#/modules/registrations/db/schema'

export const pushPlatforms = ['ios', 'android'] as const
export type PushPlatform = (typeof pushPlatforms)[number]

/** An Expo push token of one installed app, attached to a user once signed in. */
export const pushDevices = pgTable(
  'push_devices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    registrationRequestId: uuid('registration_request_id').references(
      () => registrationRequests.id,
      { onDelete: 'cascade' },
    ),
    token: text('token').notNull(),
    platform: text('platform', { enum: pushPlatforms }).notNull(),
    /** Set when Expo says the token is dead (DeviceNotRegistered) or on sign-out. */
    disabled: boolean('disabled').notNull().default(false),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('push_devices_token').on(table.token),
    index('push_devices_user_idx').on(table.userId),
    index('push_devices_registration_idx').on(table.registrationRequestId),
  ],
)

/**
 * Notifications written in the same transaction as the business change and
 * sent after it commits. `dedupeKey` makes each event happen once.
 */
export const pushOutbox = pgTable(
  'push_outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    /** Recipient: a signed-in user or a not-yet-customer registration request. */
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    registrationRequestId: uuid('registration_request_id').references(
      () => registrationRequests.id,
      { onDelete: 'cascade' },
    ),
    title: text('title').notNull(),
    body: text('body').notNull(),
    /** Opened by the app on tap: `{ orderId }` or `{ registrationId }`. */
    data: jsonb('data').$type<Record<string, string>>().notNull(),
    attempts: integer('attempts').notNull().default(0),
    sentAt: timestamp('sent_at'),
    /** Gave up (no usable device or too many failures). */
    abandonedAt: timestamp('abandoned_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('push_outbox_dedupe').on(table.dedupeKey),
    index('push_outbox_pending_idx')
      .on(table.createdAt)
      .where(sql`${table.sentAt} is null and ${table.abandonedAt} is null`),
    check(
      'push_outbox_one_recipient',
      sql`(${table.userId} is null) <> (${table.registrationRequestId} is null)`,
    ),
  ],
)

import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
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
import { riders } from '#/modules/riders/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

/** GeoJSON LineString coordinates: [longitude, latitude] pairs. */
export type StoredGeometry = { type: 'LineString'; coordinates: number[][] }

/** A round trip from a warehouse through an ordered list of points. */
export const routes = pgTable(
  'routes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id),
    name: text('name').notNull(),
    /** Line color on the map: one of `ROUTE_COLORS`. */
    color: text('color').notNull().default('#5b2a86'),
    defaultRiderId: uuid('default_rider_id').references(() => riders.id),
    active: boolean('active').notNull().default(true),
    /** Stored road path; null until computed (and after the points change). */
    geometry: jsonb('geometry').$type<StoredGeometry>(),
    distanceKm: doublePrecision('distance_km'),
    durationMin: doublePrecision('duration_min'),
    computedAt: timestamp('computed_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    check('routes_name_not_blank', sql`length(btrim(${table.name})) > 0`),
    check(
      'routes_path_consistent',
      sql`(${table.geometry} is null) = (${table.computedAt} is null) and (${table.geometry} is null) = (${table.distanceKm} is null) and (${table.geometry} is null) = (${table.durationMin} is null)`,
    ),
    check(
      'routes_path_min',
      sql`(${table.distanceKm} is null or ${table.distanceKm} >= 0) and (${table.durationMin} is null or ${table.durationMin} >= 0)`,
    ),
    uniqueIndex('routes_warehouse_name_unique').on(
      table.warehouseId,
      sql`lower(${table.name})`,
    ),
    index('routes_warehouse_idx').on(table.warehouseId, table.active),
  ],
)

export const routePoints = pgTable(
  'route_points',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    routeId: uuid('route_id')
      .notNull()
      .references(() => routes.id, { onDelete: 'cascade' }),
    /** 0-based visiting order. */
    position: integer('position').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    label: text('label').notNull().default(''),
  },
  (table) => [
    check('route_points_position_min', sql`${table.position} >= 0`),
    check(
      'route_points_coordinates_range',
      sql`${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180`,
    ),
    uniqueIndex('route_points_route_position_unique').on(
      table.routeId,
      table.position,
    ),
  ],
)

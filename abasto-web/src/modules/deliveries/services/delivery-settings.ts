/**
 * Home delivery is dormant: the owner turns it on (one flag) and describes, per
 * warehouse, where it is and the distance rings with their fixed fees. With the
 * flag off delivery paths refuse with the same message, except listing a rider's
 * open runs and settling what they already delivered.
 */
import { asc, eq } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { deliveryZones } from '#/modules/deliveries/db/schema'
import { isLatitude, isLongitude } from '#/modules/deliveries/lib/geo'
import type { Ring } from '#/modules/deliveries/lib/geo'
import {
  defaultDeliveryCutoff,
  normalizeCutoff,
} from '#/modules/deliveries/lib/delivery-date'
import { requireWarehouse } from '#/modules/inventory/services/stock-ledger'
import { orderSettings } from '#/modules/orders/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'

/** A database or an open transaction. */
type Executor = Pick<typeof db, 'select'>

export const deliveryOffMessage =
  'El reparto a domicilio no está disponible por ahora.'

const maxRings = 10
const maxRingKm = 200
const maxFeeCents = 100_000_00

export async function readDeliveryEnabled(executor: Executor = db) {
  const row = (
    await executor
      .select({ enabled: orderSettings.deliveryEnabled })
      .from(orderSettings)
      .where(eq(orderSettings.id, 1))
  ).at(0)
  return row?.enabled ?? false
}

/** Local "HH:MM" before which an order is delivered tomorrow (default 20:00). */
export async function readDeliveryCutoff(executor: Executor = db) {
  const row = (
    await executor
      .select({ cutoff: orderSettings.deliveryCutoff })
      .from(orderSettings)
      .where(eq(orderSettings.id, 1))
  ).at(0)
  return normalizeCutoff(row?.cutoff ?? '') ?? defaultDeliveryCutoff
}

/** Owner only: sets the order cutoff ("HH:MM", warehouse local time). */
export async function setDeliveryCutoff(actor: Actor, cutoff: string) {
  authorize(actor, 'warehouses.manage')
  const normalized = normalizeCutoff(cutoff)
  if (!normalized) {
    throw new AppError('invalid', 'La hora de corte no es válida.')
  }
  await db
    .insert(orderSettings)
    .values({
      id: 1,
      deliveryCutoff: normalized,
      updatedBy: actor.userId,
    })
    .onConflictDoUpdate({
      target: orderSettings.id,
      set: {
        deliveryCutoff: normalized,
        updatedBy: actor.userId,
        updatedAt: new Date(),
      },
    })
}

/** Start of the delivery paths that need the flag: refuses while it is off. */
export async function requireDeliveryEnabled(executor: Executor = db) {
  if (!(await readDeliveryEnabled(executor))) {
    throw new AppError('conflict', deliveryOffMessage)
  }
}

/** Owner only: turns home delivery on or off. */
export async function setDeliveryEnabled(actor: Actor, enabled: boolean) {
  authorize(actor, 'warehouses.manage')
  await db
    .insert(orderSettings)
    .values({ id: 1, deliveryEnabled: enabled, updatedBy: actor.userId })
    .onConflictDoUpdate({
      target: orderSettings.id,
      set: {
        deliveryEnabled: enabled,
        updatedBy: actor.userId,
        updatedAt: new Date(),
      },
    })
}

export type WarehouseDeliveryConfig = {
  id: string
  name: string
  latitude: number | null
  longitude: number | null
  rings: Array<Ring>
}

export type DeliveryAdmin = {
  enabled: boolean
  /** "HH:MM" order cutoff for next-day delivery. */
  cutoff: string
  warehouses: Array<WarehouseDeliveryConfig>
}

/** Owner only: the flag with each warehouse's coordinates and rings. */
export async function getDeliveryAdmin(actor: Actor): Promise<DeliveryAdmin> {
  authorize(actor, 'warehouses.manage')
  const rows = await db
    .select({
      id: warehouses.id,
      name: warehouses.name,
      latitude: warehouses.latitude,
      longitude: warehouses.longitude,
    })
    .from(warehouses)
    .orderBy(asc(warehouses.name))
  const rings = await db
    .select()
    .from(deliveryZones)
    .orderBy(asc(deliveryZones.maxKm))
  return {
    enabled: await readDeliveryEnabled(),
    cutoff: await readDeliveryCutoff(),
    warehouses: rows.map((row) => ({
      ...row,
      rings: rings
        .filter((ring) => ring.warehouseId === row.id)
        .map(({ maxKm, feeCents }) => ({ maxKm, feeCents })),
    })),
  }
}

export type WarehouseDeliveryInput = {
  warehouseId: string
  /** Both or neither: no coordinates means no delivery from that warehouse. */
  latitude: number | null
  longitude: number | null
  rings: Array<Ring>
}

function validate(input: WarehouseDeliveryInput) {
  const { latitude, longitude, rings } = input
  if ((latitude === null) !== (longitude === null)) {
    throw new AppError(
      'invalid',
      'Escribe la latitud y la longitud del almacén.',
    )
  }
  if (latitude !== null && longitude !== null) {
    if (!isLatitude(latitude) || !isLongitude(longitude)) {
      throw new AppError(
        'invalid',
        'Las coordenadas del almacén no son válidas.',
      )
    }
  }
  if (rings.length > maxRings) {
    throw new AppError('invalid', `Máximo ${maxRings} zonas de reparto.`)
  }
  for (const { maxKm, feeCents } of rings) {
    if (!Number.isFinite(maxKm) || maxKm <= 0 || maxKm > maxRingKm) {
      throw new AppError(
        'invalid',
        `La distancia de cada zona debe ser mayor que 0 y de ${maxRingKm} km o menos.`,
      )
    }
    if (!Number.isInteger(feeCents) || feeCents < 0 || feeCents > maxFeeCents) {
      throw new AppError('invalid', 'La tarifa de cada zona no es válida.')
    }
  }
  const distances = rings.map((ring) => ring.maxKm)
  if (new Set(distances).size !== distances.length) {
    throw new AppError(
      'invalid',
      'Dos zonas no pueden tener la misma distancia.',
    )
  }
}

/**
 * Owner only: sets where a warehouse is and replaces its rings in one
 * transaction. Allowed while the flag is off (to prepare the launch).
 */
export async function setWarehouseDelivery(
  actor: Actor,
  input: WarehouseDeliveryInput,
) {
  authorize(actor, 'warehouses.manage')
  validate(input)
  await db.transaction(async (tx) => {
    await requireWarehouse(tx, input.warehouseId)
    await tx
      .update(warehouses)
      .set({ latitude: input.latitude, longitude: input.longitude })
      .where(eq(warehouses.id, input.warehouseId))
    await tx
      .delete(deliveryZones)
      .where(eq(deliveryZones.warehouseId, input.warehouseId))
    if (input.rings.length) {
      await tx.insert(deliveryZones).values(
        input.rings.map((ring) => ({
          warehouseId: input.warehouseId,
          maxKm: ring.maxKm,
          feeCents: ring.feeCents,
        })),
      )
    }
  })
}

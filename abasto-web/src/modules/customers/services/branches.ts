/**
 * Branches of a customer: what the store customer manages from the app, and
 * what staff read. Results have the shape of the shared `branchSchema`.
 */
import { and, eq, isNotNull } from 'drizzle-orm'
import { maxBranches } from '@abasto/store-contracts'
import type { Branch, BranchFields } from '@abasto/store-contracts'
import { z } from 'zod'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { validateImage } from '#/lib/storage/image-rules'
import { getObjectStorage } from '#/lib/storage/object-storage'
import { resolvePhotoUrl } from '#/lib/storage/photo-url'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import type { Actor } from '#/modules/access/lib/policy'
import { oneLine } from '#/modules/customers/lib/one-line'
import { customerBranches } from '#/modules/customers/db/schema'
import {
  discardBranchPhotos,
  lockCustomer,
  mirrorAddresses,
  readBranches,
} from '#/modules/customers/services/branch-sync'
import type { Tx } from '#/modules/customers/services/branch-sync'
import { getCustomer } from '#/modules/customers/services/customers'
import { distanceKm } from '#/modules/deliveries/lib/geo'
import { warehouses } from '#/modules/warehouses/db/schema'

type BranchRow = typeof customerBranches.$inferSelect

const notFound = () => new AppError('not_found', 'No encontramos esa sucursal.')

/** Another customer's branch is as unknown as a missing or malformed id. */
const owned = (customerId: string, branchId: string) => {
  if (!z.uuid().safeParse(branchId).success) throw notFound()
  return and(
    eq(customerBranches.id, branchId),
    eq(customerBranches.customerId, customerId),
  )
}

async function findOwned(
  tx: Tx | typeof db,
  customerId: string,
  branchId: string,
): Promise<BranchRow> {
  const row = (
    await tx.select().from(customerBranches).where(owned(customerId, branchId))
  ).at(0)
  if (!row) throw notFound()
  return row
}

async function toViews(
  rows: Array<BranchRow>,
  storage?: ObjectStorage,
): Promise<Array<Branch>> {
  const located = await db
    .select({
      id: warehouses.id,
      name: warehouses.name,
      latitude: warehouses.latitude,
      longitude: warehouses.longitude,
    })
    .from(warehouses)
    .where(and(isNotNull(warehouses.latitude), isNotNull(warehouses.longitude)))
  return rows.map((row) => {
    const point =
      row.latitude === null || row.longitude === null
        ? null
        : { lat: row.latitude, lng: row.longitude }
    const nearest = point
      ? located
          .map(({ id, name, latitude, longitude }) => ({
            id,
            name,
            distanceKm: distanceKm(
              { latitude: point.lat, longitude: point.lng },
              { latitude: latitude!, longitude: longitude! },
            ),
          }))
          .sort((a, b) => a.distanceKm - b.distanceKm)
          .at(0)
      : undefined
    return {
      id: row.id,
      name: row.name,
      address: row.address,
      hours: row.hours,
      point,
      photoUrl: row.photoKey ? resolvePhotoUrl(row.photoKey, storage) : null,
      nearestWarehouse: nearest ?? null,
    }
  })
}

const toView = async (row: BranchRow, storage?: ObjectStorage) =>
  (await toViews([row], storage))[0]

const columns = ({ name, address, hours, point }: BranchFields) => ({
  name,
  address: oneLine(address),
  hours,
  latitude: point?.lat ?? null,
  longitude: point?.lng ?? null,
})

export async function listBranches(
  customerId: string,
  storage?: ObjectStorage,
): Promise<Array<Branch>> {
  return toViews(await readBranches(db, customerId), storage)
}

/** Staff: branches of a customer of a warehouse the actor operates. */
export async function listCustomerBranches(
  actor: Actor,
  customerId: string,
  warehouseId: string,
  storage?: ObjectStorage,
): Promise<Array<Branch>> {
  await getCustomer(actor, customerId, warehouseId)
  return listBranches(customerId, storage)
}

export async function createBranch(
  customerId: string,
  fields: BranchFields,
  storage?: ObjectStorage,
): Promise<Branch> {
  const created = await db.transaction(async (tx) => {
    await lockCustomer(tx, customerId)
    const current = await readBranches(tx, customerId)
    if (current.length >= maxBranches) {
      throw new AppError(
        'conflict',
        `Puedes tener hasta ${maxBranches} sucursales.`,
      )
    }
    const [row] = await tx
      .insert(customerBranches)
      .values({
        ...columns(fields),
        customerId,
        position: (current.at(-1)?.position ?? -1) + 1,
      })
      .returning()
    await mirrorAddresses(tx, customerId)
    return row
  })
  return toView(created, storage)
}

/** Full replace of the editable fields. */
export async function updateBranch(
  customerId: string,
  branchId: string,
  fields: BranchFields,
  storage?: ObjectStorage,
): Promise<Branch> {
  const updated = await db.transaction(async (tx) => {
    await lockCustomer(tx, customerId)
    const row = (
      await tx
        .update(customerBranches)
        .set(columns(fields))
        .where(owned(customerId, branchId))
        .returning()
    ).at(0)
    if (!row) throw notFound()
    await mirrorAddresses(tx, customerId)
    return row
  })
  return toView(updated, storage)
}

export async function deleteBranch(
  customerId: string,
  branchId: string,
  storage?: ObjectStorage,
): Promise<void> {
  const removed = await db.transaction(async (tx) => {
    await lockCustomer(tx, customerId)
    const row = (
      await tx
        .delete(customerBranches)
        .where(owned(customerId, branchId))
        .returning()
    ).at(0)
    if (!row) throw notFound()
    await mirrorAddresses(tx, customerId)
    return row
  })
  await discardBranchPhotos([removed.photoKey], storage)
}

export async function setBranchPhoto(
  customerId: string,
  branchId: string,
  photo: Uint8Array,
  storage: ObjectStorage = getObjectStorage(),
): Promise<Branch> {
  // Refuse before uploading anything.
  await findOwned(db, customerId, branchId)
  const kind = validateImage(photo)
  const key = `branches/${crypto.randomUUID()}.${kind.extension}`
  await storage.put(key, photo, kind.contentType)
  let previous: string | null
  let updated: BranchRow
  try {
    ;[previous, updated] = await db.transaction(async (tx) => {
      await lockCustomer(tx, customerId)
      const current = await findOwned(tx, customerId, branchId)
      const [row] = await tx
        .update(customerBranches)
        .set({ photoKey: key })
        .where(owned(customerId, branchId))
        .returning()
      return [current.photoKey, row] as const
    })
  } catch (error) {
    await discardBranchPhotos([key], storage)
    throw error
  }
  await discardBranchPhotos([previous], storage)
  return toView(updated, storage)
}

/**
 * Rider accounts for the mobile app: a closed base like store customers.
 * The owner or the manager of the rider's warehouse creates a `rider` user
 * linked from `riders.user_id` and hands the credentials over; that account
 * only ever reaches the rider endpoints of the mobile API.
 */
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { auth } from '#/lib/auth'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { visibleEmail } from '#/modules/access/lib/username'
import {
  insertUser,
  hashPassword,
  prepareUser,
} from '#/modules/access/services/access'
import { resetAccountPassword } from '#/modules/access/services/accounts'
import { riders } from '#/modules/riders/db/schema'
import { riderNotFound } from '#/modules/riders/services/riders'
import { warehouses } from '#/modules/warehouses/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'

export const riderSignInMessage = 'Inicia sesión con tu cuenta de repartidor.'
const inactiveMessage = 'Tu cuenta no está activa. Comunícate con el almacén.'
const noAccessMessage = 'Este repartidor aún no tiene acceso a la app.'

/** The signed-in rider behind a mobile request. */
export type SignedRider = {
  userId: string
  riderId: string
  riderName: string
  warehouseId: string
  warehouseName: string
}

/** Loads the active rider behind the session; customers and staff are refused. */
export async function requireRider(headers: Headers): Promise<SignedRider> {
  const current = await auth.api.getSession({ headers })
  if (!current) throw new AppError('unauthorized', riderSignInMessage)
  const row = (
    await db
      .select({
        role: user.role,
        disabled: user.disabled,
        riderId: riders.id,
        riderName: riders.name,
        active: riders.active,
        warehouseId: riders.warehouseId,
        warehouseName: warehouses.name,
      })
      .from(user)
      .innerJoin(riders, eq(riders.userId, user.id))
      .innerJoin(warehouses, eq(warehouses.id, riders.warehouseId))
      .where(eq(user.id, current.user.id))
  ).at(0)
  if (!row || row.role !== 'rider') {
    throw new AppError('unauthorized', riderSignInMessage)
  }
  if (!row.active || row.disabled) {
    throw new AppError('forbidden', inactiveMessage)
  }
  return {
    userId: current.user.id,
    riderId: row.riderId,
    riderName: row.riderName,
    warehouseId: row.warehouseId,
    warehouseName: row.warehouseName,
  }
}

export type RiderAccess = {
  username: string | null
  email: string | null
  disabled: boolean
}

/** Warehouse and login of the rider; authorizes the owner or the warehouse manager. */
async function loadTarget(actor: Actor, riderId: string) {
  if (!isUuid(riderId)) throw riderNotFound()
  const target = (
    await db
      .select({
        warehouseId: riders.warehouseId,
        name: riders.name,
        userId: riders.userId,
      })
      .from(riders)
      .where(eq(riders.id, riderId))
  ).at(0)
  if (!target) throw riderNotFound()
  authorize(actor, 'warehouse.manage', target.warehouseId)
  return target
}

/** The rider's app sign-in, or null when it has no access yet. */
export async function getRiderAccess(
  actor: Actor,
  riderId: string,
): Promise<RiderAccess | null> {
  const target = await loadTarget(actor, riderId)
  if (!target.userId) return null
  const row = (
    await db
      .select({
        username: user.username,
        email: user.email,
        disabled: user.disabled,
      })
      .from(user)
      .where(eq(user.id, target.userId))
  ).at(0)
  return row ? { ...row, email: visibleEmail(row.email) } : null
}

/** Creates the rider's app account. One account per rider. */
export async function grantRiderAccess(
  actor: Actor,
  input: { riderId: string; username: string; password: string },
): Promise<{ username: string | null }> {
  const target = await loadTarget(actor, input.riderId)
  const prepared = await prepareUser(
    { name: target.name, username: input.username, password: input.password },
    'rider',
  )
  return db.transaction(async (tx) => {
    const locked = (
      await tx
        .select({ userId: riders.userId })
        .from(riders)
        .where(eq(riders.id, input.riderId))
        .for('update')
    ).at(0)
    if (!locked) throw riderNotFound()
    if (locked.userId) {
      throw new AppError(
        'conflict',
        'Este repartidor ya tiene acceso a la app.',
      )
    }
    const created = await insertUser(tx, prepared)
    await tx
      .update(riders)
      .set({ userId: created.id })
      .where(eq(riders.id, input.riderId))
    return { username: created.username }
  })
}

/** Sets a new password and signs the rider out everywhere. */
export async function setRiderAccessPassword(
  actor: Actor,
  input: { riderId: string; password: string },
): Promise<void> {
  const target = await loadTarget(actor, input.riderId)
  if (!target.userId) throw new AppError('not_found', noAccessMessage)
  const passwordHash = await hashPassword(input.password)
  await resetAccountPassword(target.userId, passwordHash)
}

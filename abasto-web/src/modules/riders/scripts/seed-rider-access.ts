/**
 * DEV ONLY. Not imported by app code.
 * Usage: bun src/modules/riders/scripts/seed-rider-access.ts
 *
 * Gives the demo rider "Rosa Demo" (warehouse Centro) a login for the rider
 * app through the real service: username `rosa`, password `abasto-2026`.
 * Safe to rerun: when she already has access only the password is reset.
 */
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import {
  getRiderAccess,
  grantRiderAccess,
  setRiderAccessPassword,
} from '#/modules/riders/services/rider-access'
import { riders } from '#/modules/riders/db/schema'

const USERNAME = 'rosa'
const PASSWORD = 'abasto-2026'

const rider = (
  await db.select().from(riders).where(eq(riders.name, 'Rosa Demo'))
).at(0)
if (!rider) throw new Error('No existe la repartidora "Rosa Demo".')
const owner = (
  await db.select({ id: user.id }).from(user).where(eq(user.role, 'owner'))
).at(0)
if (!owner) throw new Error('No hay dueño.')
const actor = {
  userId: owner.id,
  role: 'owner' as const,
  assignments: new Map(),
}

if (await getRiderAccess(actor, rider.id)) {
  await setRiderAccessPassword(actor, { riderId: rider.id, password: PASSWORD })
  console.log(`Contraseña de ${USERNAME} restablecida.`)
} else {
  await grantRiderAccess(actor, {
    riderId: rider.id,
    username: USERNAME,
    password: PASSWORD,
  })
  console.log(`Acceso creado: ${USERNAME} / ${PASSWORD}`)
}
process.exit(0)

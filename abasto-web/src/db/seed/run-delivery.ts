/**
 * Adds only the delivery demo (store and rider logins, routes, a few pending
 * delivery orders) to a development database that already has data.
 * Idempotent: it finds by name/login first and never deletes or overwrites.
 * Usage: bun run db:seed:delivery [Warehouse]   (default Tejupilco; the
 * alias Centro uses the Tejupilco profile). Password from SEED_PASSWORD.
 * Set OSRM_URL to compute the routes' paths.
 */
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { seedDeliveryDemo } from '#/db/seed/delivery-demo'
import { defaultSeedPassword } from '#/db/seed/seed'
import { minPasswordLength } from '#/lib/auth'

const password = process.env.SEED_PASSWORD ?? defaultSeedPassword
if (password.length < minPasswordLength) {
  console.error(
    `SEED_PASSWORD debe tener al menos ${minPasswordLength} caracteres.`,
  )
  process.exit(1)
}
if (process.env.NODE_ENV === 'production') {
  console.error('La seed no corre en producción.')
  process.exit(1)
}

const owner = (
  await db.select({ id: user.id }).from(user).where(eq(user.role, 'owner'))
).at(0)
if (!owner) {
  console.error('No hay dueño: corre primero `bun run db:seed`.')
  process.exit(1)
}
const warehouseName = process.argv[2] ?? 'Tejupilco'
const summary = await seedDeliveryDemo({
  owner: { userId: owner.id, role: 'owner', assignments: new Map() },
  warehouseName,
  password,
})
console.log(`Demo de entregas en «${warehouseName}»:`)
console.table(
  summary.logins.map((login) => ({
    Superficie: login.surface,
    Rol: login.role,
    Usuario: login.user,
    Contraseña: login.password,
    Almacén: login.warehouse,
  })),
)
for (const note of summary.notes) console.log(`· ${note}`)
process.exit(0)

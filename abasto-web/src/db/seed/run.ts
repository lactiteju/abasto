/**
 * Loads the seed business into the development database.
 * Usage: bun run db:seed   (password from SEED_PASSWORD, default below)
 * Runs only on an empty database; an owner created with auth:create-owner is reused.
 * Includes the delivery demo (store and rider logins, routes, pending orders);
 * set OSRM_URL to also compute the routes' paths. For a database that already
 * has data use `bun run db:seed:delivery`.
 */
import { defaultSeedPassword, seedDatabase } from '#/db/seed/seed'
import { minPasswordLength } from '#/lib/auth'
import { AppError } from '#/lib/errors'

const password = process.env.SEED_PASSWORD ?? defaultSeedPassword
if (password.length < minPasswordLength) {
  console.error(
    `SEED_PASSWORD debe tener al menos ${minPasswordLength} caracteres.`,
  )
  process.exit(1)
}

try {
  const { users, demo } = await seedDatabase({ password })
  console.log('Seed cargada. Accesos para probar todo el flujo:')
  console.table([
    ...users.map((u) => ({
      Superficie: 'Consola web',
      Rol: u.role,
      Usuario: u.email,
      Contraseña: u.password ?? '(la tuya)',
      Almacén: u.warehouses,
    })),
    ...demo.logins.map((login) => ({
      Superficie: login.surface,
      Rol: login.role,
      Usuario: login.user,
      Contraseña: login.password,
      Almacén: login.warehouse,
    })),
  ])
  for (const note of demo.notes) console.log(`· ${note}`)
  process.exit(0)
} catch (error) {
  if (error instanceof AppError) {
    console.error(error.message)
    process.exit(1)
  }
  throw error
}

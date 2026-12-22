/**
 * Full development seed for the web console and the mobile apps.
 * Usage: bun run db:seed:dev [--reset <database name>]
 * Password from SEED_PASSWORD; set OSRM_URL to compute routes and outings.
 * Without --reset it only runs on an empty database (an owner may exist).
 * With it, everything but the owner accounts is deleted first.
 */
import { runDevSeed } from '#/db/seed/dev-seed'
import { defaultSeedPassword } from '#/db/seed/seed'
import { minPasswordLength } from '#/lib/auth'
import { AppError } from '#/lib/errors'

const fail = (message: string): never => {
  console.error(message)
  process.exit(1)
}

const args = process.argv.slice(2)
if (args.length && (args[0] !== '--reset' || args.length !== 2)) {
  fail('Uso: bun run db:seed:dev [--reset <nombre de la base>]')
}
const password = process.env.SEED_PASSWORD ?? defaultSeedPassword
if (password.length < minPasswordLength) {
  fail(`SEED_PASSWORD debe tener al menos ${minPasswordLength} caracteres.`)
}

try {
  const { users, demo } = await runDevSeed({
    databaseUrl: process.env.DATABASE_URL ?? fail('Falta DATABASE_URL.'),
    nodeEnv: process.env.NODE_ENV,
    reset: args[1],
    password,
  })
  console.log('Seed de desarrollo cargada. Accesos para probar:')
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
  if (error instanceof AppError) fail(error.message)
  throw error
}

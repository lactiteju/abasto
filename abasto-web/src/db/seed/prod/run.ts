/**
 * Loads the production catalog snapshot and creates the owner.
 * Usage: OWNER_PASSWORD=... bun run db:seed:prod [--name "Nombre"] [--email correo]
 * Runs only on an empty, migrated database; allowed with NODE_ENV=production.
 */
import { parseArgs } from 'node:util'
import { AppError } from '#/lib/errors'
import { seedProd } from '#/db/seed/prod/seed-prod'

const { values } = parseArgs({
  options: { name: { type: 'string' }, email: { type: 'string' } },
})

const password = process.env.OWNER_PASSWORD
if (!password) {
  console.error('Falta OWNER_PASSWORD en el entorno.')
  process.exit(1)
}

try {
  const summary = await seedProd({ ...values, password })
  console.log('Seed de producción cargada:')
  console.table(summary)
  process.exit(0)
} catch (error) {
  if (error instanceof AppError) {
    console.error(error.message)
    process.exit(1)
  }
  throw error
}

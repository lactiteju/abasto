/**
 * The whole dev seed behind `bun run db:seed:dev`, with the guards that keep
 * it away from any database that is not a development one.
 */
import { count, eq, ne, sql } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { seedLiveDemo } from '#/db/seed/live-demo'
import { seedOrdersDemo } from '#/db/seed/orders-demo'
import { seedDatabase } from '#/db/seed/seed'
import type { SeedSummary } from '#/db/seed/seed'
import { AppError } from '#/lib/errors'
import { products, suppliers } from '#/modules/catalog/db/schema'
import { customers } from '#/modules/customers/db/schema'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import { warehouses } from '#/modules/warehouses/db/schema'

const localHosts = ['localhost', '127.0.0.1', '[::1]']

/** Name of the target database; throws when it is not a development one. */
export function assertDevDatabase(databaseUrl: string, nodeEnv?: string) {
  if (nodeEnv === 'production') {
    throw new AppError('forbidden', 'La seed no corre en producción.')
  }
  const url = new URL(databaseUrl)
  const name = decodeURIComponent(url.pathname.slice(1))
  const allowed =
    name.endsWith('dev') ||
    name.endsWith('_test') ||
    (name === 'abasto' && localHosts.includes(url.hostname))
  if (!allowed) {
    throw new AppError(
      'forbidden',
      `La base «${name}» no es de desarrollo: su nombre debe terminar en «dev» o «_test», o ser «abasto» en localhost.`,
    )
  }
  return name
}

async function hasData() {
  const counts = await Promise.all([
    db.select({ value: count() }).from(warehouses),
    db.select({ value: count() }).from(suppliers),
    db.select({ value: count() }).from(products),
    db.select({ value: count() }).from(customers),
    db.select({ value: count() }).from(user).where(ne(user.role, 'owner')),
  ])
  return counts.some(([row]) => row.value > 0)
}

/**
 * Empties every table of the `public` schema (never `drizzle`), keeping the
 * owner accounts and the business identity, in one transaction.
 */
async function resetKeepingOwners() {
  const { rows } = await db.execute<{ name: string }>(
    sql`select tablename as name from pg_tables where schemaname = 'public'`,
  )
  const tables = rows.map(({ name }) => `"public"."${name}"`).join(', ')
  await db.transaction(async (tx) => {
    for (const statement of [
      // Append-only tables refuse TRUNCATE unless this transaction opts in.
      `set local abasto.allow_truncate = on`,
      `create temp table keep_user on commit drop as select * from "public"."user" where role = 'owner'`,
      `create temp table keep_account on commit drop as select a.* from "public"."account" a join keep_user u on u.id = a.user_id`,
      `create temp table keep_business on commit drop as select * from "public"."business_settings"`,
      `truncate table ${tables} restart identity cascade`,
      `insert into "public"."user" select * from keep_user`,
      `insert into "public"."account" select * from keep_account`,
      `insert into "public"."business_settings" select * from keep_business`,
    ]) {
      await tx.execute(sql.raw(statement))
    }
  })
}

export async function runDevSeed({
  databaseUrl,
  nodeEnv,
  reset,
  password,
  provider,
}: {
  /** The URL the shared client is connected to. */
  databaseUrl: string
  nodeEnv?: string
  /** Exact database name, given to wipe it first. */
  reset?: string
  password: string
  provider?: RoutingProvider
}): Promise<SeedSummary> {
  const name = assertDevDatabase(databaseUrl, nodeEnv)
  const connected = await db.execute<{ name: string }>(
    sql`select current_database() as name`,
  )
  if (connected.rows[0].name !== name) {
    throw new AppError(
      'conflict',
      'La conexión no apunta a la base indicada en la URL.',
    )
  }
  if (reset !== undefined) {
    if (reset !== name) {
      throw new AppError(
        'invalid',
        `--reset debe llevar el nombre exacto de la base («${name}»). No se cambió nada.`,
      )
    }
    await resetKeepingOwners()
  } else if (await hasData()) {
    throw new AppError(
      'conflict',
      `La base ya tiene datos. No se cambió nada; para reiniciarla usa --reset ${name}.`,
    )
  }

  const { users, demo } = await seedDatabase({ password, provider })
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, 'owner'))
  const owner = {
    userId: row.id,
    role: 'owner' as const,
    assignments: new Map(),
  }
  for (const warehouseName of ['Tejupilco', 'Arcelia']) {
    const { notes } = await seedOrdersDemo({ owner, warehouseName })
    demo.notes.push(...notes.map((note) => `${warehouseName}: ${note}`))
  }
  const live = await seedLiveDemo({ owner, password, provider })
  demo.logins.push(...live.logins)
  demo.notes.push(...live.notes)
  return { users, demo }
}

/**
 * Adds a batch of orders in every state to a development database that already
 * has data. Every run adds more; it never deletes or overwrites.
 * Usage: bun run db:seed:orders [Warehouse...]   (default Arcelia Tejupilco)
 */
import { asc, eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { seedOrdersDemo } from '#/db/seed/orders-demo'
import { orderCode } from '#/modules/counter/lib/order-format'

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://none').hostname
if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1'].includes(host)
) {
  console.error('Los pedidos de demostración solo se crean en una base local.')
  process.exit(1)
}

const owner = (
  await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, 'owner'))
    .orderBy(asc(user.createdAt))
).at(0)
if (!owner) {
  console.error('No hay dueño: corre primero `bun run db:seed`.')
  process.exit(1)
}

const requested = process.argv.slice(2)
for (const warehouseName of requested.length
  ? requested
  : ['Arcelia', 'Tejupilco']) {
  const { created, notes } = await seedOrdersDemo({
    owner: { userId: owner.id, role: 'owner', assignments: new Map() },
    warehouseName,
  })
  console.log(`Pedidos creados en «${warehouseName}»: ${created.length}`)
  console.table(
    created.map(({ label, orderId }) => ({
      Pedido: orderCode(orderId),
      Escenario: label,
    })),
  )
  for (const note of notes) console.log(`· ${note}`)
}
process.exit(0)

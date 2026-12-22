import { beforeEach, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { seedOrdersDemo } from '#/db/seed/orders-demo'
import { defaultSeedPassword, seedDatabase } from '#/db/seed/seed'
import { resetDatabase } from '#/db/testing'
import type { Actor } from '#/modules/access/lib/policy'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { orders } from '#/modules/orders/db/schema'

beforeEach(() => resetDatabase(db))

const snapshot = () =>
  db
    .select({
      id: orders.id,
      status: orders.status,
      delivery: orderDeliveries.status,
      riderId: orderDeliveries.riderId,
    })
    .from(orders)
    .leftJoin(orderDeliveries, eq(orderDeliveries.orderId, orders.id))

test('adds one order per state and leaves the existing ones alone', async () => {
  await seedDatabase({ password: defaultSeedPassword })
  const [row] = await db.select().from(user).where(eq(user.role, 'owner'))
  const owner: Actor = { userId: row.id, role: 'owner', assignments: new Map() }
  const before = await snapshot()

  const result = await seedOrdersDemo({ owner, warehouseName: 'Arcelia' })
  expect(result.notes).toEqual([])
  expect(result.created).toHaveLength(12)

  const after = await snapshot()
  const added = after.filter(({ id }) => !before.some((old) => old.id === id))
  expect(after.filter(({ id }) => before.some((old) => old.id === id))).toEqual(
    expect.arrayContaining(before),
  )
  const states = added
    .map((order) =>
      [order.status, order.delivery, order.riderId && 'rider']
        .filter(Boolean)
        .join(' '),
    )
    .sort()
  expect(states).toEqual([
    'Cancelado',
    'Recogido',
    'Recogido Entregado rider',
    'Reservado',
    'Reservado',
    'Reservado',
    'Reservado',
    'Reservado En camino rider',
    'Reservado Pendiente',
    'Reservado Pendiente',
    'Reservado Pendiente rider',
    'Vencido',
  ])
}, 120_000)

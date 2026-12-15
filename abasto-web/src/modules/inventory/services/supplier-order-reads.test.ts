import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { purchases } from '#/modules/inventory/db/schema'
import { listSupplierOrders } from '#/modules/inventory/services/supplier-order-reads'
import { createSupplierOrder } from '#/modules/inventory/services/supplier-orders'
import {
  errorOf,
  lineFor,
  setupSupplierOrders,
} from '#/modules/inventory/services/supplier-testing'
import type { SupplierFixture } from '#/modules/inventory/services/supplier-testing'

beforeEach(() => resetDatabase(db))

const place = (fx: SupplierFixture, warehouseId = fx.a.id) =>
  createSupplierOrder(fx.owner, {
    supplierId: fx.supplier.id,
    warehouseId,
    expectedOn: '2026-11-10',
    lines: [lineFor(fx.milk, 1)],
  })

const markReceived = (fx: SupplierFixture, id: string, receivedAt: string) =>
  db
    .update(purchases)
    .set({
      status: 'Recibido',
      receivedAt: new Date(receivedAt),
      receivedBy: fx.owner.userId,
    })
    .where(eq(purchases.id, id))

describe('listSupplierOrders: received history', () => {
  test('received orders come most recent reception first, with their reception date', async () => {
    const fx = await setupSupplierOrders()
    const early = await place(fx)
    const late = await place(fx)
    const middle = await place(fx)
    await place(fx) // still waiting
    await markReceived(fx, early.id, '2026-11-01T10:00:00Z')
    await markReceived(fx, late.id, '2026-11-20T10:00:00Z')
    await markReceived(fx, middle.id, '2026-11-10T10:00:00Z')
    const listed = await listSupplierOrders(fx.owner, {
      warehouseId: fx.a.id,
      status: 'Recibido',
    })
    expect(listed.map((row) => row.id)).toEqual([late.id, middle.id, early.id])
    expect(listed.every((row) => row.status === 'Recibido')).toBe(true)
    expect(listed[0].receivedAt?.toISOString()).toBe('2026-11-20T10:00:00.000Z')
    expect(listed[0].lineCount).toBe(1)
  })

  test('limit keeps only the newest ones', async () => {
    const fx = await setupSupplierOrders()
    const ids = []
    for (const day of ['01', '02', '03']) {
      const order = await place(fx)
      await markReceived(fx, order.id, `2026-11-${day}T10:00:00Z`)
      ids.push(order.id)
    }
    const listed = await listSupplierOrders(fx.owner, {
      warehouseId: fx.a.id,
      status: 'Recibido',
      limit: 2,
    })
    expect(listed.map((row) => row.id)).toEqual([ids[2], ids[1]])
  })

  test('only the warehouse asked for, and only for those who manage it', async () => {
    const fx = await setupSupplierOrders()
    const here = await place(fx)
    const there = await place(fx, fx.b.id)
    await markReceived(fx, here.id, '2026-11-01T10:00:00Z')
    await markReceived(fx, there.id, '2026-11-02T10:00:00Z')
    const listed = await listSupplierOrders(fx.owner, {
      warehouseId: fx.a.id,
      status: 'Recibido',
    })
    expect(listed.map((row) => row.id)).toEqual([here.id])
    const denied = await errorOf(() =>
      listSupplierOrders(fx.managerB, {
        warehouseId: fx.a.id,
        status: 'Recibido',
      }),
    )
    expect([denied.code, denied.message]).toEqual([
      'forbidden',
      'No tienes permiso para esta acción.',
    ])
  })
})

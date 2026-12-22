import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { createCustomer } from '#/modules/customers/services/customers'
import { incidents } from '#/modules/incidents/db/schema'
import {
  createIncident,
  listMyIncidents,
  listWarehouseIncidents,
  resolveIncident,
} from '#/modules/incidents/services/incidents'
import { orderLines } from '#/modules/orders/db/schema'
import { pickupOrder } from '#/modules/orders/services/order-actions'
import {
  setupSales,
  errorOf,
  payCash,
  useClock,
} from '#/modules/cash/services/testing'
import type { StoreCustomer } from '#/modules/store/services/store-access'
import { withoutStorageEnv } from '#/lib/storage/testing'

afterEach(() => useClock(null))

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])

function memoryStorage() {
  const objects = new Set<string>()
  const storage: ObjectStorage = {
    async put(key) {
      objects.add(key)
    },
    async delete(key) {
      objects.delete(key)
    },
    publicUrl: (key) => `https://media.test/${key}`,
    keyFromUrl: () => null,
  }
  return { storage, objects }
}

const asStore = (customerId: string, customerName: string): StoreCustomer => ({
  userId: 'u',
  customerId,
  customerName,
})

/** An order of 3 pieces picked up now (clock fixed at noon, Mexico City). */
async function setup() {
  useClock(() => new Date('2026-12-10T18:00:00Z'))
  await resetDatabase(db)
  const fx = await setupSales()
  const order = await fx.place(3)
  await pickupOrder(fx.staffA, order.id, { ...payCash, tenderedCents: 3000 })
  const [line] = await db
    .select()
    .from(orderLines)
    .where(eq(orderLines.orderId, order.id))
  const shopper = asStore(fx.customer.id, fx.customer.name)
  const fields = (extra: object = {}) => ({
    lineId: line.id,
    type: 'Dañado',
    quantity: 2,
    description: 'Cajas rotas',
    ...extra,
  })
  return { ...fx, order, line, shopper, fields, ...memoryStorage() }
}

describe('createIncident', () => {
  test('records an open incident with the photo for a picked-up line', async () => {
    const fx = await setup()
    const view = await createIncident(
      fx.shopper,
      fx.order.id,
      fx.fields(),
      png,
      fx.storage,
    )
    expect(view).toMatchObject({
      status: 'Abierta',
      type: 'Dañado',
      quantity: 2,
      resolution: null,
      lineId: fx.line.id,
    })
    expect(fx.objects.size).toBe(1)
    expect([...fx.objects][0]).toStartWith('incidents/')
    expect(await listMyIncidents(fx.shopper)).toHaveLength(1)
  })

  test('only the order customer; another customer sees it as not found', async () => {
    const fx = await setup()
    const other = await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Otra Tienda',
    })
    const failure = await errorOf(() =>
      createIncident(
        asStore(other.id, other.name),
        fx.order.id,
        fx.fields(),
        png,
        fx.storage,
      ),
    )
    expect(failure.code).toBe('not_found')
    expect(fx.objects.size).toBe(0)
    expect(await listMyIncidents(asStore(other.id, other.name))).toEqual([])
  })

  test('refuses an order that is not Recogido', async () => {
    const fx = await setup()
    const pending = await fx.place(2)
    const [pendingLine] = await db
      .select()
      .from(orderLines)
      .where(eq(orderLines.orderId, pending.id))
    const failure = await errorOf(() =>
      createIncident(
        fx.shopper,
        pending.id,
        fx.fields({ lineId: pendingLine.id, quantity: 1 }),
        png,
        fx.storage,
      ),
    )
    expect(failure.code).toBe('conflict')
  })

  test('same calendar day in the business time zone, not 24 hours', async () => {
    const fx = await setup() // picked up 12:00 on Dec 10 (Mexico City)
    useClock(() => new Date('2026-12-11T05:30:00Z')) // 23:30 Dec 10 there
    expect(
      (
        await createIncident(
          fx.shopper,
          fx.order.id,
          fx.fields(),
          png,
          fx.storage,
        )
      ).status,
    ).toBe('Abierta')
  })

  test('refuses the next day even a few hours after pickup', async () => {
    const fx = await setup()
    useClock(() => new Date('2026-12-11T07:00:00Z')) // 01:00 Dec 11 there
    const failure = await errorOf(() =>
      createIncident(fx.shopper, fx.order.id, fx.fields(), png, fx.storage),
    )
    expect(failure.code).toBe('conflict')
    expect(fx.objects.size).toBe(0)
  })

  test('quantity must fit the line', async () => {
    const fx = await setup()
    const failure = await errorOf(() =>
      createIncident(
        fx.shopper,
        fx.order.id,
        fx.fields({ quantity: 4 }),
        png,
        fx.storage,
      ),
    )
    expect(failure.code).toBe('invalid')
    expect(
      (
        await errorOf(() =>
          createIncident(
            fx.shopper,
            fx.order.id,
            fx.fields({ quantity: 0 }),
            png,
            fx.storage,
          ),
        )
      ).code,
    ).toBe('invalid')
  })

  test('one open incident per line; allowed again after it is resolved', async () => {
    const fx = await setup()
    const first = await createIncident(
      fx.shopper,
      fx.order.id,
      fx.fields(),
      png,
      fx.storage,
    )
    const again = await errorOf(() =>
      createIncident(fx.shopper, fx.order.id, fx.fields(), png, fx.storage),
    )
    expect(again.code).toBe('conflict')
    await resolveIncident(fx.owner, first.id, {
      resolution: 'Solo registro',
      note: '',
    })
    expect(
      (
        await createIncident(
          fx.shopper,
          fx.order.id,
          fx.fields({ type: 'Faltante', quantity: 1 }),
          png,
          fx.storage,
        )
      ).type,
    ).toBe('Faltante')
  })

  test('rejects a bad type and a non-image', async () => {
    const fx = await setup()
    expect(
      (
        await errorOf(() =>
          createIncident(
            fx.shopper,
            fx.order.id,
            fx.fields({ type: 'Otro' }),
            png,
            fx.storage,
          ),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(() =>
          createIncident(
            fx.shopper,
            fx.order.id,
            fx.fields(),
            Uint8Array.from([1, 2, 3]),
            fx.storage,
          ),
        )
      ).code,
    ).toBe('invalid')
    expect(fx.objects.size).toBe(0)
  })
})

describe('warehouse side', () => {
  test('owner and the warehouse manager list and resolve; a manager of another warehouse cannot', async () => {
    const fx = await setup()
    const view = await createIncident(
      fx.shopper,
      fx.order.id,
      fx.fields(),
      png,
      fx.storage,
    )
    const listed = await listWarehouseIncidents(fx.staffA, fx.a.id, fx.storage)
    expect(listed).toHaveLength(1)
    expect(listed[0]).toMatchObject({
      customerName: 'Distribuidora Norte',
      photoUrl: expect.stringContaining('https://media.test/incidents/'),
    })
    expect(
      (
        await errorOf(() =>
          listWarehouseIncidents(fx.managerB, fx.a.id, fx.storage),
        )
      ).code,
    ).toBe('forbidden')
    expect(
      (
        await errorOf(() =>
          resolveIncident(fx.managerB, view.id, {
            resolution: 'Reposición',
            note: '',
          }),
        )
      ).code,
    ).toBe('forbidden')

    await resolveIncident(fx.staffA, view.id, {
      resolution: 'Reposición',
      note: 'Pasa por tu reposición',
    })
    const [mine] = await listMyIncidents(fx.shopper)
    expect(mine).toMatchObject({
      status: 'Resuelta',
      resolution: 'Reposición',
      note: 'Pasa por tu reposición',
    })
    expect(mine.resolvedAt).not.toBeNull()
    const [row] = await db.select().from(incidents)
    expect(row.resolvedBy).toBe(fx.staffA.userId)
  })

  test('cannot resolve twice or with an unknown resolution', async () => {
    const fx = await setup()
    const view = await createIncident(
      fx.shopper,
      fx.order.id,
      fx.fields(),
      png,
      fx.storage,
    )
    expect(
      (
        await errorOf(() =>
          resolveIncident(fx.owner, view.id, { resolution: 'x', note: '' }),
        )
      ).code,
    ).toBe('invalid')
    await resolveIncident(fx.owner, view.id, {
      resolution: 'Reposición',
      note: '',
    })
    expect(
      (
        await errorOf(() =>
          resolveIncident(fx.owner, view.id, {
            resolution: 'Reposición',
            note: '',
          }),
        )
      ).code,
    ).toBe('conflict')
  })
})

describe('warehouse list without object storage', () => {
  test('returns URL photos unchanged and an empty list', async () => {
    const fx = await setup()
    await withoutStorageEnv(async () => {
      expect(await listWarehouseIncidents(fx.owner, fx.a.id)).toEqual([])
    })
    await createIncident(fx.shopper, fx.order.id, fx.fields(), png, fx.storage)
    const url = 'https://photos.test/carton.jpg'
    await db.update(incidents).set({ photoKey: url })
    await withoutStorageEnv(async () => {
      const [row] = await listWarehouseIncidents(fx.owner, fx.a.id)
      expect(row.photoUrl).toBe(url)
    })
  })
})

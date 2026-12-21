import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { errorOf, setupRiders } from '#/modules/riders/services/testing'
import { warehouses } from '#/modules/warehouses/db/schema'
import { setWarehouseLocation } from '#/modules/warehouses/services/warehouse-location'

beforeEach(() => resetDatabase(db))

const read = async (id: string) =>
  (await db.select().from(warehouses).where(eq(warehouses.id, id)))[0]

describe('setWarehouseLocation', () => {
  test('owner and own manager can set it', async () => {
    const fx = await setupRiders()
    await setWarehouseLocation(fx.owner, {
      warehouseId: fx.a.id,
      latitude: 18.9,
      longitude: -100.1,
    })
    expect((await read(fx.a.id)).latitude).toBe(18.9)
    await setWarehouseLocation(fx.managerA, {
      warehouseId: fx.a.id,
      latitude: 19,
      longitude: -100,
    })
    expect((await read(fx.a.id)).longitude).toBe(-100)
  })

  test('another warehouse manager and customers are refused', async () => {
    const fx = await setupRiders()
    for (const actor of [fx.managerB, fx.customerActor]) {
      expect(
        (
          await errorOf(() =>
            setWarehouseLocation(actor, {
              warehouseId: fx.a.id,
              latitude: 19,
              longitude: -100,
            }),
          )
        ).code,
      ).toBe('forbidden')
    }
    expect((await read(fx.a.id)).latitude).toBeNull()
  })

  test('rejects invalid coordinates', async () => {
    const fx = await setupRiders()
    expect(
      (
        await errorOf(() =>
          setWarehouseLocation(fx.owner, {
            warehouseId: fx.a.id,
            latitude: 91,
            longitude: 0,
          }),
        )
      ).code,
    ).toBe('invalid')
  })
})

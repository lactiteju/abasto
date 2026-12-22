import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import {
  createRider,
  listRiders,
  setRiderActive,
  updateRider,
} from '#/modules/riders/services/riders'
import { errorOf, setupRiders } from '#/modules/riders/services/testing'

beforeEach(() => resetDatabase(db))

describe('riders catalog', () => {
  test('creates, renames, deactivates and lists riders of a warehouse', async () => {
    const fx = await setupRiders()
    const created = await createRider(fx.owner, {
      warehouseId: fx.a.id,
      name: '  Pedro  ',
    })
    expect(created).toMatchObject({ name: 'Pedro', active: true })
    expect(
      await updateRider(fx.owner, {
        riderId: created.id,
        name: ' Pedro R. ',
        phone: '55 1234-5678',
      }),
    ).toMatchObject({ name: 'Pedro R.', phone: '5512345678' })
    await setRiderActive(fx.owner, { riderId: created.id, active: false })
    await createRider(fx.owner, { warehouseId: fx.b.id, name: 'Otro' })
    const listed = await listRiders(fx.managerA, { warehouseId: fx.a.id })
    expect(listed.map((r) => [r.name, r.active])).toEqual([
      ['Luis', true],
      ['Marta', true],
      ['Pedro R.', false],
    ])
    await setRiderActive(fx.owner, { riderId: created.id, active: true })
    expect(
      (await listRiders(fx.owner, { warehouseId: fx.a.id })).at(-1)?.active,
    ).toBe(true)
  })

  test('refuses blank and duplicate names in the same warehouse', async () => {
    const fx = await setupRiders()
    expect(
      (
        await errorOf(() =>
          createRider(fx.owner, { warehouseId: fx.a.id, name: '   ' }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(() =>
          createRider(fx.owner, { warehouseId: fx.a.id, name: 'luis' }),
        )
      ).code,
    ).toBe('conflict')
    expect(
      (
        await errorOf(() =>
          updateRider(fx.owner, { riderId: fx.other.id, name: 'LUIS' }),
        )
      ).code,
    ).toBe('conflict')
    // The same name is fine in another warehouse.
    await createRider(fx.owner, { warehouseId: fx.b.id, name: 'Luis' })
  })

  test('edits name and phone; a bad phone changes nothing', async () => {
    const fx = await setupRiders()
    const riderId = fx.rider.id
    await updateRider(fx.owner, { riderId, name: 'Luis', phone: '5512345678' })
    const before = await listRiders(fx.owner, { warehouseId: fx.a.id })
    const error = await errorOf(() =>
      updateRider(fx.owner, { riderId, name: 'Otro', phone: '123' }),
    )
    expect([error.code, error.message]).toEqual([
      'invalid',
      'El teléfono debe tener 10 dígitos.',
    ])
    expect(await listRiders(fx.owner, { warehouseId: fx.a.id })).toEqual(before)
    expect(
      await updateRider(fx.owner, { riderId, name: 'Luis', phone: '' }),
    ).toMatchObject({ phone: null })
  })

  test('access: only the owner edits the catalog; managers only list their warehouse, customers nothing', async () => {
    const fx = await setupRiders()
    const denied = (run: () => Promise<unknown>) =>
      errorOf(run).then((error) => error.code)
    for (const manager of [fx.managerA, fx.managerB]) {
      expect(
        await denied(() =>
          createRider(manager, { warehouseId: fx.a.id, name: 'X' }),
        ),
      ).toBe('forbidden')
    }
    expect(
      await denied(() =>
        updateRider(fx.managerA, { riderId: fx.rider.id, name: 'X' }),
      ),
    ).toBe('forbidden')
    expect(
      await denied(() =>
        setRiderActive(fx.managerA, { riderId: fx.rider.id, active: false }),
      ),
    ).toBe('forbidden')
    expect(
      await denied(() =>
        updateRider(fx.managerB, { riderId: fx.rider.id, name: 'X' }),
      ),
    ).toBe('forbidden')
    expect(
      await denied(() =>
        setRiderActive(fx.managerB, { riderId: fx.rider.id, active: false }),
      ),
    ).toBe('forbidden')
    expect(
      await denied(() => listRiders(fx.managerB, { warehouseId: fx.a.id })),
    ).toBe('forbidden')
    expect(
      await denied(() =>
        createRider(fx.customerActor, { warehouseId: fx.a.id, name: 'X' }),
      ),
    ).toBe('forbidden')
    expect(
      await denied(() =>
        listRiders(fx.customerActor, { warehouseId: fx.a.id }),
      ),
    ).toBe('forbidden')
  })

  test('a malformed or unknown id is not found, never another scope', async () => {
    const fx = await setupRiders()
    for (const riderId of ['nope', '00000000-0000-4000-8000-000000000000']) {
      expect(
        (await errorOf(() => updateRider(fx.owner, { riderId, name: 'X' })))
          .code,
      ).toBe('not_found')
    }
    expect(
      (await errorOf(() => listRiders(fx.owner, { warehouseId: 'nope' }))).code,
    ).toBe('not_found')
  })
})

test('an omitted phone is kept', async () => {
  const fx = await setupRiders()
  const riderId = fx.rider.id
  await updateRider(fx.owner, { riderId, name: 'Luis', phone: '5512345678' })
  expect(
    await updateRider(fx.owner, { riderId, name: 'Luis B' }),
  ).toMatchObject({ name: 'Luis B', phone: '5512345678' })
})

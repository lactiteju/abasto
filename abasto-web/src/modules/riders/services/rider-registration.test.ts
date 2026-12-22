import { beforeEach, describe, expect, test } from 'bun:test'
import { asc } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { resetDatabase } from '#/db/testing'
import { signInUsername } from '#/modules/access/lib/testing'
import { requireRider } from '#/modules/riders/services/rider-access'
import { registerRider } from '#/modules/riders/services/rider-registration'
import { listRiders } from '#/modules/riders/services/riders'
import { errorOf, setupRiders } from '#/modules/riders/services/testing'
import type { RidersFixture } from '#/modules/riders/services/testing'

beforeEach(() => resetDatabase(db))

const form = (fx: RidersFixture) => ({
  warehouseId: fx.a.id,
  name: '  Pedro  ',
  phone: '(55) 1234-5678',
  username: ' Pedro.R ',
  password: 'repartidor-1',
})

const state = async (fx: RidersFixture) => ({
  riders: await listRiders(fx.owner, { warehouseId: fx.a.id }),
  users: await db.select().from(user).orderBy(asc(user.id)),
})

describe('registerRider', () => {
  test('creates the rider with phone and an account that signs in', async () => {
    const fx = await setupRiders()
    const created = await registerRider(fx.owner, form(fx))
    expect(created).toMatchObject({
      name: 'Pedro',
      phone: '5512345678',
      username: 'pedro.r',
      active: true,
      warehouseId: fx.a.id,
    })
    const session = await requireRider(
      await signInUsername('pedro.r', 'repartidor-1'),
    )
    expect(session).toMatchObject({
      riderId: created.id,
      userId: created.userId!,
      riderName: 'Pedro',
    })
  })

  test('the phone is optional', async () => {
    const fx = await setupRiders()
    const created = await registerRider(fx.owner, { ...form(fx), phone: '  ' })
    expect(created.phone).toBeNull()
  })

  test('managers and customers are refused and nothing is stored', async () => {
    const fx = await setupRiders()
    const before = await state(fx)
    for (const actor of [fx.managerA, fx.customerActor]) {
      // Invalid fields too: permission is checked before anything else.
      for (const input of [form(fx), { ...form(fx), password: 'x' }]) {
        expect((await errorOf(() => registerRider(actor, input))).code).toBe(
          'forbidden',
        )
      }
    }
    expect(await state(fx)).toEqual(before)
  })

  test('a failed registration leaves neither rider nor user', async () => {
    const fx = await setupRiders()
    await registerRider(fx.owner, form(fx))
    const before = await state(fx)
    const cases = [
      [
        { name: 'LUIS', username: 'nuevo' },
        'conflict',
        'Ya hay un repartidor con ese nombre en el almacén.',
      ],
      [
        { name: 'Nuevo', username: 'PEDRO.R' },
        'conflict',
        'Ya existe un usuario con ese nombre de usuario.',
      ],
      [
        { name: 'Nuevo', username: 'nuevo', password: '1234567' },
        'invalid',
        'La contraseña debe tener al menos 8 caracteres.',
      ],
      [
        { name: 'Nuevo', username: 'nuevo', phone: '551234567' },
        'invalid',
        'El teléfono debe tener 10 dígitos.',
      ],
    ] as const
    for (const [changes, code, message] of cases) {
      const error = await errorOf(() =>
        registerRider(fx.owner, { ...form(fx), ...changes }),
      )
      expect([error.code, error.message]).toEqual([code, message])
      expect(await state(fx)).toEqual(before)
    }
  })
})

test('registrations racing for a username leave one rider and one user', async () => {
  const fx = await setupRiders()
  const before = await state(fx)
  const results = await Promise.allSettled(
    ['Uno', 'Dos'].map((name) =>
      registerRider(fx.owner, { ...form(fx), name }),
    ),
  )
  expect(results.map(({ status }) => status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ])
  const after = await state(fx)
  expect(after.riders).toHaveLength(before.riders.length + 1)
  expect(after.users).toHaveLength(before.users.length + 1)
})

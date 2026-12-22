import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { customers } from '#/modules/customers/db/schema'
import { listBranches } from '#/modules/customers/services/branches'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { errorOf, setupActors } from '#/modules/customers/services/testing'
import { registrationRequests } from '#/modules/registrations/db/schema'
import {
  approveRegistration,
  getRegistrationStatus,
  listRegistrations,
  rejectRegistration,
  submitRegistration,
} from '#/modules/registrations/services/registrations'
import { signInUsername } from '#/modules/access/lib/testing'
import { withoutStorageEnv } from '#/lib/storage/testing'

beforeEach(() => resetDatabase(db))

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

const fields = (warehouseId: string, extra: object = {}) => ({
  businessName: 'Abarrotes Lupita',
  contactName: 'Lupita Pérez',
  phone: '722 123 4567',
  email: 'Lupita@Correo.test',
  address: 'Calle Hidalgo 34, Centro',
  warehouseId,
  ...extra,
})

async function submit(warehouseId: string, extra: object = {}) {
  const { storage, objects } = memoryStorage()
  const view = await submitRegistration(
    fields(warehouseId, extra),
    png,
    storage,
  )
  return { view, objects }
}

describe('submitRegistration', () => {
  test('stores a pending request with normalized contact data and the photo', async () => {
    const { warehouse } = await setupActors()
    const { view, objects } = await submit(warehouse.id)
    expect(view.status).toBe('Pendiente')
    expect(view.warehouseName).toBe('Tejupilco')
    expect(objects.size).toBe(1)
    const row = (await db.select().from(registrationRequests))[0]
    expect(row.phone).toBe('7221234567')
    expect(row.email).toBe('lupita@correo.test')
    expect(row.photoKey).toStartWith('registrations/')
    expect((await getRegistrationStatus(view.id)).status).toBe('Pendiente')
  })

  test('rejects bad phone, bad email, non-image and unknown warehouse', async () => {
    const { warehouse } = await setupActors()
    const { storage, objects } = memoryStorage()
    const run = (input: object, bytes: Uint8Array = png) =>
      errorOf(() =>
        submitRegistration(fields(warehouse.id, input), bytes, storage),
      )
    expect((await run({ phone: '123' })).code).toBe('invalid')
    expect((await run({ email: 'nope' })).code).toBe('invalid')
    expect((await run({}, Uint8Array.from([1, 2, 3]))).code).toBe('invalid')
    expect(
      (await run({ warehouseId: '00000000-0000-4000-8000-000000000000' })).code,
    ).toBe('invalid')
    expect(objects.size).toBe(0)
    expect(await db.select().from(registrationRequests)).toHaveLength(0)
  })

  test('refuses a second pending request with the same phone or email', async () => {
    const { warehouse } = await setupActors()
    await submit(warehouse.id)
    const { storage, objects } = memoryStorage()
    const byEmail = await errorOf(() =>
      submitRegistration(
        fields(warehouse.id, { phone: '7229999999' }),
        png,
        storage,
      ),
    )
    const byPhone = await errorOf(() =>
      submitRegistration(
        fields(warehouse.id, { email: 'otro@correo.test' }),
        png,
        storage,
      ),
    )
    expect(byEmail.code).toBe('conflict')
    expect(byPhone.code).toBe('conflict')
    expect(objects.size).toBe(0)
  })

  test('allows a new request once the previous one was rejected', async () => {
    const { owner, warehouse } = await setupActors()
    const first = await submit(warehouse.id)
    await rejectRegistration(owner, first.view.id, 'Foto borrosa')
    expect((await submit(warehouse.id)).view.status).toBe('Pendiente')
  })
})

describe('review authorization', () => {
  test('owner and the warehouse manager list; a manager of another warehouse cannot', async () => {
    const { owner, staff, warehouse, other } = await setupActors()
    await submit(warehouse.id)
    const stub = { publicUrl: (key: string) => `https://media.test/${key}` }
    expect(await listRegistrations(owner, warehouse.id, stub)).toHaveLength(1)
    expect(await listRegistrations(staff, warehouse.id, stub)).toHaveLength(1)
    expect(
      (await errorOf(() => listRegistrations(staff, other.id, stub))).code,
    ).toBe('forbidden')
  })

  test('a manager of another warehouse cannot approve or reject', async () => {
    const { staff, other } = await setupActors()
    const { view } = await submit(other.id)
    const approve = await errorOf(() =>
      approveRegistration(staff, view.id, {
        username: 'lupita',
        password: 'secreto-123',
      }),
    )
    const reject = await errorOf(() => rejectRegistration(staff, view.id, 'no'))
    expect(approve.code).toBe('not_found')
    expect(reject.code).toBe('not_found')
    expect((await getRegistrationStatus(view.id)).status).toBe('Pendiente')
  })
})

describe('approve and reject', () => {
  test('the warehouse manager approves: customer + login are created and can sign in', async () => {
    const { staff, warehouse } = await setupActors()
    const { view } = await submit(warehouse.id)
    const result = await approveRegistration(staff, view.id, {
      username: 'lupita',
      password: 'secreto-123',
    })
    expect(result.username).toBe('lupita')
    const customer = (
      await db
        .select()
        .from(customers)
        .where(eq(customers.id, result.customerId))
    )[0]
    expect(customer.name).toBe('Abarrotes Lupita')
    expect(customer.warehouseId).toBe(warehouse.id)
    expect(customer.phone).toBe('7221234567')
    expect(customer.userId).not.toBeNull()
    const status = await getRegistrationStatus(view.id)
    expect(status.status).toBe('Aprobada')
    expect(status.reviewedAt).not.toBeNull()
    expect(await signInUsername('lupita', 'secreto-123')).toBeInstanceOf(
      Headers,
    )
  })

  test('a line break in the address stays one address and one branch', async () => {
    const { staff, warehouse } = await setupActors()
    const { view } = await submit(warehouse.id, {
      address: 'Hidalgo 34, \nCentro',
    })
    const { customerId } = await approveRegistration(staff, view.id, {
      username: 'lupita',
      password: 'secreto-123',
    })
    const [customer] = await db
      .select({ addresses: customers.addresses })
      .from(customers)
      .where(eq(customers.id, customerId))
    expect(customer.addresses).toEqual(['Hidalgo 34, Centro'])
    expect(
      (await listBranches(customerId, memoryStorage().storage)).map(
        (branch) => branch.address,
      ),
    ).toEqual(['Hidalgo 34, Centro'])
  })

  test('approving twice conflicts and a taken username leaves nothing behind', async () => {
    const { owner, warehouse } = await setupActors()
    const first = await submit(warehouse.id)
    await approveRegistration(owner, first.view.id, {
      username: 'lupita',
      password: 'secreto-123',
    })
    expect(
      (
        await errorOf(() =>
          approveRegistration(owner, first.view.id, {
            username: 'otro',
            password: 'secreto-123',
          }),
        )
      ).code,
    ).toBe('conflict')
    const second = await submit(warehouse.id, {
      businessName: 'Otra tienda',
      phone: '7220000000',
      email: 'otra@correo.test',
    })
    const clash = await errorOf(() =>
      approveRegistration(owner, second.view.id, {
        username: 'lupita',
        password: 'secreto-123',
      }),
    )
    expect(clash.code).toBe('conflict')
    expect(await db.select().from(customers)).toHaveLength(1)
    expect((await getRegistrationStatus(second.view.id)).status).toBe(
      'Pendiente',
    )
  })

  test('reject stores the reason; it needs one and only works while pending', async () => {
    const { owner, warehouse } = await setupActors()
    const { view } = await submit(warehouse.id)
    expect(
      (await errorOf(() => rejectRegistration(owner, view.id, '  '))).code,
    ).toBe('invalid')
    await rejectRegistration(owner, view.id, 'Fachada ilegible')
    const status = await getRegistrationStatus(view.id)
    expect(status.status).toBe('Rechazada')
    expect(status.reason).toBe('Fachada ilegible')
    expect(
      (await errorOf(() => rejectRegistration(owner, view.id, 'x'))).code,
    ).toBe('conflict')
    expect(await db.select().from(customers)).toHaveLength(0)
  })

  test('an unknown id is not found', async () => {
    expect(
      (
        await errorOf(() =>
          getRegistrationStatus('00000000-0000-4000-8000-000000000000'),
        )
      ).code,
    ).toBe('not_found')
  })
})

describe('lists without object storage', () => {
  test('returns URL photos unchanged and an empty list', async () => {
    const { owner, warehouse, other } = await setupActors()
    await submit(warehouse.id)
    const url = 'https://photos.test/store.jpg'
    await db.update(registrationRequests).set({ photoKey: url })
    await withoutStorageEnv(async () => {
      const [row] = await listRegistrations(owner, warehouse.id)
      expect(row.photoUrl).toBe(url)
      expect(await listRegistrations(owner, other.id)).toEqual([])
    })
  })

  test('an object key still needs storage', async () => {
    const { owner, warehouse } = await setupActors()
    await submit(warehouse.id)
    await withoutStorageEnv(async () => {
      const failure = await errorOf(() =>
        listRegistrations(owner, warehouse.id),
      )
      expect(failure.message).toBe(
        'El almacenamiento de imágenes no está configurado.',
      )
    })
  })
})

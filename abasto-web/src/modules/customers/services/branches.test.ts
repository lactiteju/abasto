import { beforeEach, describe, expect, test } from 'bun:test'
import { maxBranches } from '@abasto/store-contracts'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import {
  createBranch,
  deleteBranch,
  listBranches,
  listCustomerBranches,
  setBranchPhoto,
  updateBranch,
} from '#/modules/customers/services/branches'
import {
  createCustomer,
  updateCustomer,
} from '#/modules/customers/services/customers'
import { customerBranches, customers } from '#/modules/customers/db/schema'
import { setupOrders, useClock } from '#/modules/orders/services/testing'
import {
  approveRegistration,
  submitRegistration,
} from '#/modules/registrations/services/registrations'
import { warehouses } from '#/modules/warehouses/db/schema'
import { withoutStorageEnv } from '#/lib/storage/testing'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])

function memoryStorage() {
  const objects = new Set<string>()
  const storage: ObjectStorage = {
    put: async (key) => void objects.add(key),
    delete: async (key) => void objects.delete(key),
    publicUrl: (key) => `https://media.test/${key}`,
    keyFromUrl: () => null,
  }
  return { objects, storage }
}

const fields = (address: string, extra: object = {}) => ({
  name: 'Tienda',
  address,
  hours: '',
  point: null,
  ...extra,
})

async function addressesOf(customerId: string) {
  const [row] = await db
    .select({ addresses: customers.addresses })
    .from(customers)
    .where(eq(customers.id, customerId))
  return row.addresses
}

const rows = (customerId: string) =>
  db
    .select()
    .from(customerBranches)
    .where(eq(customerBranches.customerId, customerId))
    .orderBy(customerBranches.position)

describe('mirror of customers.addresses', () => {
  test('follows every branch write, in position order', async () => {
    const fx = await setupOrders()
    const id = fx.customer.id
    const first = await createBranch(id, fields('Hidalgo 34'))
    await createBranch(id, fields('Morelos 108'))
    expect(await addressesOf(id)).toEqual(['Hidalgo 34', 'Morelos 108'])
    await updateBranch(id, first.id, fields('Juárez 1\nCentro'))
    expect(await addressesOf(id)).toEqual(['Juárez 1 Centro', 'Morelos 108'])
    await deleteBranch(id, first.id)
    expect(await addressesOf(id)).toEqual(['Morelos 108'])
  })
})

describe('staff save the addresses', () => {
  const point = { lat: 19.4, lng: -99.1 }

  async function withTwo() {
    const fx = await setupOrders()
    const id = fx.customer.id
    const media = memoryStorage()
    for (const [name, address] of [
      ['Matriz', 'Hidalgo 34'],
      ['Bodega', 'Morelos 108'],
    ]) {
      const branch = await createBranch(
        id,
        fields(address, { name, hours: '7 a 21', point }),
      )
      await setBranchPhoto(id, branch.id, png, media.storage)
    }
    const save = (addresses: Array<string>) =>
      updateCustomer(fx.owner, id, { addresses }, fx.a.id, media.storage)
    return { fx, id, media, save, before: await rows(id) }
  }

  test('creating a customer creates its branches', async () => {
    const fx = await setupOrders()
    const one = await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Uno',
      addresses: ['Hidalgo 34'],
    })
    const two = await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Dos',
      addresses: ['Hidalgo 34', ' ', 'Morelos 108'],
    })
    expect((await rows(one.id)).map((b) => b.name)).toEqual(['Uno'])
    expect((await rows(two.id)).map((b) => [b.name, b.address])).toEqual([
      ['Sucursal 1', 'Hidalgo 34'],
      ['Sucursal 2', 'Morelos 108'],
    ])
  })

  test('unchanged addresses keep their branch as is, even reordered', async () => {
    const { id, save, before } = await withTwo()
    await save(['Morelos 108', 'Hidalgo 34'])
    expect(await rows(id)).toEqual([
      { ...before[1], position: 0 },
      { ...before[0], position: 1 },
    ])
  })

  test('a changed address keeps name, hours and photo but loses the pin', async () => {
    const { id, save, before, media } = await withTwo()
    await save(['Hidalgo 34', 'Juárez 5'])
    expect(await rows(id)).toEqual([
      before[0],
      { ...before[1], address: 'Juárez 5', latitude: null, longitude: null },
    ])
    expect(media.objects.size).toBe(2)
  })

  test('extra lines create branches and missing lines remove theirs', async () => {
    const { id, save, before, media } = await withTwo()
    await save(['Hidalgo 34', 'Morelos 108', 'Juárez 5'])
    expect((await rows(id)).map((b) => b.name)).toEqual([
      'Matriz',
      'Bodega',
      'Sucursal 3',
    ])
    await save(['Morelos 108'])
    expect(await rows(id)).toEqual([{ ...before[1], position: 0 }])
    expect([...media.objects]).toEqual([before[1].photoKey!])
  })

  test('a save without addresses leaves branches alone', async () => {
    const { fx, id, before } = await withTwo()
    await updateCustomer(fx.owner, id, { notes: 'x' }, fx.a.id)
    expect(await rows(id)).toEqual(before)
  })

  test('staff read the branches only within the customer warehouse', async () => {
    const { fx, id, media } = await withTwo()
    const list = await listCustomerBranches(
      fx.owner,
      id,
      fx.a.id,
      media.storage,
    )
    expect(list.map((b) => [b.name, b.hours, b.point])).toEqual([
      ['Matriz', '7 a 21', point],
      ['Bodega', '7 a 21', point],
    ])
    expect(list[0].photoUrl).toStartWith('https://media.test/branches/')
    const [other] = await db
      .insert(warehouses)
      .values({ name: 'Lejos' })
      .returning()
    await expect(
      listCustomerBranches(fx.owner, id, other.id, media.storage),
    ).rejects.toThrow('No encontramos ese cliente.')
  })
})

describe('registration approval', () => {
  test('creates the branch with the facade photo, which is never deleted', async () => {
    const fx = await setupOrders()
    const media = memoryStorage()
    const request = await submitRegistration(
      {
        businessName: 'Abarrotes Lupita',
        contactName: 'Lupita',
        phone: '7221234567',
        email: 'lupita@correo.test',
        address: 'Hidalgo 34, Centro',
        warehouseId: fx.a.id,
      },
      png,
      media.storage,
    )
    const { customerId } = await approveRegistration(fx.owner, request.id, {
      username: 'lupita',
      password: 'cliente-123',
    })
    const [facade] = [...media.objects]
    const [branch] = await listBranches(customerId, media.storage)
    expect(branch).toMatchObject({
      name: 'Abarrotes Lupita',
      address: 'Hidalgo 34, Centro',
      point: null,
      photoUrl: `https://media.test/${facade}`,
    })
    await setBranchPhoto(customerId, branch.id, png, media.storage)
    expect(media.objects.has(facade)).toBe(true)
    await deleteBranch(customerId, branch.id, media.storage)
    expect([...media.objects]).toEqual([facade])
  })
})

describe('limit', () => {
  test('concurrent creations never pass maxBranches', async () => {
    const fx = await setupOrders()
    const id = fx.customer.id
    for (let n = 1; n < maxBranches; n++) {
      await createBranch(id, fields(`Calle ${n}`))
    }
    const results = await Promise.allSettled(
      [1, 2, 3, 4].map((n) => createBranch(id, fields(`Extra ${n}`))),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await rows(id)).toHaveLength(maxBranches)
    expect(await addressesOf(id)).toHaveLength(maxBranches)
  })
})

describe('photo objects', () => {
  async function one() {
    const fx = await setupOrders()
    const media = memoryStorage()
    const branch = await createBranch(fx.customer.id, fields('Hidalgo 34'))
    return { id: fx.customer.id, branch, ...media }
  }

  test('replacing and deleting remove the old branch object', async () => {
    const { id, branch, objects, storage } = await one()
    await setBranchPhoto(id, branch.id, png, storage)
    const [first] = [...objects]
    expect(first).toMatch(/^branches\/[0-9a-f-]{36}\.png$/)
    const replaced = await setBranchPhoto(id, branch.id, png, storage)
    expect(objects.size).toBe(1)
    expect(objects.has(first)).toBe(false)
    expect(replaced.photoUrl).toBe(`https://media.test/${[...objects][0]}`)
    await deleteBranch(id, branch.id, storage)
    expect(objects.size).toBe(0)
  })

  test('a failed database write deletes the new object and keeps the old', async () => {
    const { id, branch, objects, storage } = await one()
    await setBranchPhoto(id, branch.id, png, storage)
    const before = await rows(id)
    const [old] = [...objects]
    // The branch disappears between the upload and the write.
    const racing: ObjectStorage = {
      ...storage,
      put: async (key, body, type) => {
        await storage.put(key, body, type)
        await db.delete(customerBranches)
      },
    }
    await expect(setBranchPhoto(id, branch.id, png, racing)).rejects.toThrow(
      'No encontramos esa sucursal.',
    )
    expect([...objects]).toEqual([old])
    expect(before).toHaveLength(1)
  })

  test('a file that is not an image stores nothing', async () => {
    const { id, branch, objects, storage } = await one()
    await expect(
      setBranchPhoto(id, branch.id, Uint8Array.from([1, 2, 3]), storage),
    ).rejects.toThrow('JPG, PNG o WebP')
    expect(objects.size).toBe(0)
  })
})

describe('photos stored as URLs', () => {
  const url = 'https://photos.test/store.jpg'

  test('are listed unchanged without object storage', async () => {
    const fx = await setupOrders()
    await createBranch(fx.customer.id, fields('Hidalgo 34'))
    await db.update(customerBranches).set({ photoKey: url })
    await withoutStorageEnv(async () => {
      const [branch] = await listBranches(fx.customer.id)
      expect(branch.photoUrl).toBe(url)
    })
  })

  test('are never deleted from storage', async () => {
    const fx = await setupOrders()
    const branch = await createBranch(fx.customer.id, fields('Hidalgo 34'))
    await db.update(customerBranches).set({ photoKey: url })
    const deleted: Array<string> = []
    const { storage } = memoryStorage()
    await deleteBranch(fx.customer.id, branch.id, {
      ...storage,
      delete: async (key) => void deleted.push(key),
    })
    expect(deleted).toEqual([])
  })
})

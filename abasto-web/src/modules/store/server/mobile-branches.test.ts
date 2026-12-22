import { beforeEach, describe, expect, test } from 'bun:test'
import {
  apiErrorSchema,
  branchSchema,
  branchesSchema,
  maxBranches,
  okSchema,
  orderSchema,
  ordersSchema,
  warehousesSchema,
} from '@abasto/store-contracts'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import { createBranch } from '#/modules/customers/services/branches'
import { createCustomer } from '#/modules/customers/services/customers'
import { customerBranches, customers } from '#/modules/customers/db/schema'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import {
  branchPhotoPoster,
  deleteBranchEndpoint,
  getBranches,
  getOrders,
  getWarehouses,
  postBranch,
  postBranchUpdate,
  postOrder,
} from '#/modules/store/server/mobile-endpoints'
import { grantStoreAccess } from '#/modules/store/services/store-access'
import { warehouses } from '#/modules/warehouses/db/schema'

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})

const url = (path: string) => `http://localhost:3000/api/mobile/v1${path}`
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
const storage = {
  put: async () => undefined,
  delete: async () => undefined,
  publicUrl: (key: string) => `https://media.test/${key}`,
  keyFromUrl: () => null,
}
const fields = {
  name: 'Matriz',
  address: 'Calle Hidalgo 34',
  hours: 'Lunes a sábado',
  point: { lat: 19.4426, lng: -99.1332 },
}

async function setup() {
  const fx = await setupOrders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 50 })
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'norte@cliente.test',
    password: 'cliente-123',
  })
  const auth = await signIn('norte@cliente.test', 'cliente-123')
  const cookie = auth.get('cookie') ?? ''
  const get = (path: string) => new Request(url(path), { headers: auth })
  const send = (path: string, body?: unknown, method = 'POST') =>
    new Request(url(path), {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const photo = () => {
    const body = new FormData()
    body.set('photo', new File([png], 'x.png', { type: 'image/png' }))
    return new Request(url('/branches/x/photo'), {
      method: 'POST',
      headers: { cookie },
      body,
    })
  }
  const list = async () =>
    branchesSchema.parse(await (await getBranches(get('/branches'))).json())
  return { ...fx, get, send, photo, list }
}

const stored = async () => ({
  branches: await db
    .select()
    .from(customerBranches)
    .orderBy(customerBranches.id),
  addresses: await db
    .select({ id: customers.id, addresses: customers.addresses })
    .from(customers)
    .orderBy(customers.id),
})

describe('branches API', () => {
  test('create, list, replace and delete', async () => {
    const fx = await setup()
    expect(await fx.list()).toEqual([])
    const created = await postBranch(fx.send('/branches', fields))
    expect(created.status).toBe(200)
    const branch = branchSchema.parse(await created.json())
    expect(branch).toMatchObject({
      ...fields,
      photoUrl: null,
      nearestWarehouse: null,
    })
    expect(await fx.list()).toEqual([branch])
    const replaced = await postBranchUpdate(
      fx.send(`/branches/${branch.id}`, {
        name: 'Centro',
        address: 'Morelos 108',
        point: null,
      }),
      branch.id,
    )
    expect(branchSchema.parse(await replaced.json())).toMatchObject({
      name: 'Centro',
      address: 'Morelos 108',
      hours: '',
      point: null,
    })
    const removed = await deleteBranchEndpoint(
      fx.send(`/branches/${branch.id}`, undefined, 'DELETE'),
      branch.id,
    )
    expect(okSchema.parse(await removed.json())).toEqual({ ok: true })
    expect(await fx.list()).toEqual([])
  })

  test('the photo upload answers the branch', async () => {
    const fx = await setup()
    const branch = await createBranch(fx.customer.id, fields)
    const response = await branchPhotoPoster(branch.id, storage)(fx.photo())
    expect(response.status).toBe(200)
    expect(branchSchema.parse(await response.json()).photoUrl).toStartWith(
      'https://media.test/branches/',
    )
    const empty = await branchPhotoPoster(
      branch.id,
      storage,
    )(fx.send(`/branches/${branch.id}/photo`))
    expect(empty.status).toBe(422)
  })

  test('invalid fields are 422 and store nothing', async () => {
    const fx = await setup()
    const before = await stored()
    for (const body of [
      { ...fields, name: 'A' },
      { ...fields, address: 'abc' },
      { ...fields, point: { lat: 91, lng: 0 } },
    ]) {
      expect((await postBranch(fx.send('/branches', body))).status).toBe(422)
    }
    expect(await stored()).toEqual(before)
  })

  test("another customer's, unknown or malformed ids are 404 and change nothing", async () => {
    const fx = await setup()
    const other = await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Otro',
      addresses: ['Juárez 5'],
    })
    const [theirs] = await db
      .select()
      .from(customerBranches)
      .where(eq(customerBranches.customerId, other.id))
    const before = await stored()
    for (const id of [theirs.id, crypto.randomUUID(), 'no-es-un-id']) {
      for (const response of [
        await postBranchUpdate(fx.send(`/branches/${id}`, fields), id),
        await deleteBranchEndpoint(
          fx.send(`/branches/${id}`, undefined, 'DELETE'),
          id,
        ),
        await branchPhotoPoster(id, {
          ...storage,
          put: async () => {
            throw new Error('nothing may be uploaded')
          },
        })(fx.photo()),
      ]) {
        expect(response.status).toBe(404)
        expect(apiErrorSchema.parse(await response.json()).error.code).toBe(
          'not_found',
        )
      }
    }
    expect(await stored()).toEqual(before)
    expect(await fx.list()).toEqual([])
  })

  test('one branch past the limit is 409 and stores nothing', async () => {
    const fx = await setup()
    for (let n = 0; n < maxBranches; n++) {
      await createBranch(fx.customer.id, fields)
    }
    const before = await stored()
    const response = await postBranch(fx.send('/branches', fields))
    expect(response.status).toBe(409)
    expect(await stored()).toEqual(before)
  })

  test('no session is 401', async () => {
    const anonymous = (path: string, method = 'GET') =>
      new Request(url(path), { method })
    for (const response of [
      await getBranches(anonymous('/branches')),
      await postBranch(anonymous('/branches', 'POST')),
      await postBranchUpdate(anonymous('/branches/x', 'POST'), 'x'),
      await deleteBranchEndpoint(anonymous('/branches/x', 'DELETE'), 'x'),
      await branchPhotoPoster(
        'x',
        storage,
      )(anonymous('/branches/x/photo', 'POST')),
    ]) {
      expect(response.status).toBe(401)
    }
  })

  test('nearest located warehouse, and warehouse points', async () => {
    const fx = await setup()
    await createBranch(fx.customer.id, fields)
    const unpinned = await createBranch(fx.customer.id, {
      ...fields,
      point: null,
    })
    expect((await fx.list()).map((b) => b.nearestWarehouse)).toEqual([
      null,
      null,
    ])
    await db
      .update(warehouses)
      .set({ latitude: 19.4326, longitude: -99.1332 })
      .where(eq(warehouses.id, fx.a.id))
    await db
      .insert(warehouses)
      .values({ name: 'Lejos', latitude: 21, longitude: -99.1332 })
    const branches = await fx.list()
    expect(branches[0].nearestWarehouse).toEqual({
      id: fx.a.id,
      name: fx.a.name,
      distanceKm: 1.11,
    })
    expect(branches.find((b) => b.id === unpinned.id)?.nearestWarehouse).toBe(
      null,
    )
    const points = async () =>
      warehousesSchema.parse(
        await (await getWarehouses(fx.get('/warehouses'))).json(),
      )
    expect(await points()).toEqual([
      { id: fx.a.id, name: fx.a.name, point: { lat: 19.4326, lng: -99.1332 } },
    ])
    await db.update(warehouses).set({ latitude: null, longitude: null })
    expect((await points())[0].point).toBeNull()
  })

  test('a placed order keeps its address when the branch changes or goes', async () => {
    const fx = await setup()
    await setWarehouseDelivery(fx.owner, {
      warehouseId: fx.a.id,
      latitude: 19.4326,
      longitude: -99.1332,
      rings: [{ maxKm: 2, feeCents: 2500 }],
    })
    await setDeliveryEnabled(fx.owner, true)
    const branch = await createBranch(fx.customer.id, fields)
    const placed = await postOrder(
      fx.send('/orders', {
        warehouseId: fx.a.id,
        lines: [{ presentationId: fx.pieceId, quantity: 1 }],
        fulfillment: 'delivery',
        delivery: {
          address: fields.address,
          phone: '5512345678',
          ...fields.point,
        },
      }),
    )
    const order = orderSchema.parse(await placed.json())
    const address = async () =>
      ordersSchema.parse(await (await getOrders(fx.get('/orders'))).json())[0]
        .delivery?.address
    await postBranchUpdate(
      fx.send(`/branches/${branch.id}`, { ...fields, address: 'Morelos 108' }),
      branch.id,
    )
    expect(await address()).toBe(order.delivery!.address)
    await deleteBranchEndpoint(
      fx.send(`/branches/${branch.id}`, undefined, 'DELETE'),
      branch.id,
    )
    expect(await address()).toBe(fields.address)
  })
})

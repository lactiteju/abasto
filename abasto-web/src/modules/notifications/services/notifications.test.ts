import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { createExpoSender, usePushSender } from '#/lib/push/expo-push'
import type { PushMessage, PushSender } from '#/lib/push/expo-push'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { customers } from '#/modules/customers/db/schema'
import { pushDevices, pushOutbox } from '#/modules/notifications/db/schema'
import {
  registerDevice,
  unregisterDevice,
} from '#/modules/notifications/services/devices'
import { flushPushOutbox } from '#/modules/notifications/services/outbox'
import { sweepOrderPushes } from '#/modules/notifications/services/sweep'
import {
  createIncident,
  resolveIncident,
} from '#/modules/incidents/services/incidents'
import { orderLines, orders } from '#/modules/orders/db/schema'
import {
  cancelOrder,
  pickupOrder,
} from '#/modules/orders/services/order-actions'
import { createOrder } from '#/modules/orders/services/orders'
import { sellNow } from '#/modules/orders/services/sell-now'
import {
  approveRegistration,
  submitRegistration,
} from '#/modules/registrations/services/registrations'
import { grantStoreAccess } from '#/modules/store/services/store-access'
import {
  errorOf,
  payCash,
  setupSales,
  useClock,
} from '#/modules/cash/services/testing'

const token = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]'
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
const storage: ObjectStorage = {
  async put() {},
  async delete() {},
  publicUrl: (key) => `https://media.test/${key}`,
  keyFromUrl: () => null,
}

function recorder(
  reply: (message: PushMessage) => { ok: boolean; error?: string } = () => ({
    ok: true,
  }),
) {
  const sent: Array<PushMessage> = []
  const sender: PushSender = {
    async send(messages) {
      sent.push(...messages)
      return messages.map((m) => {
        const r = reply(m)
        return r.ok
          ? { ok: true as const }
          : { ok: false as const, error: r.error! }
      })
    },
  }
  return { sent, sender }
}

/** Sales fixture whose customer has a store login and one registered phone. */
async function setup() {
  useClock(() => new Date('2026-12-10T18:00:00Z'))
  await resetDatabase(db)
  const fx = await setupSales()
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'tienda@cliente.test',
    password: 'cliente-123',
  })
  const [{ userId }] = await db
    .select({ userId: customers.userId })
    .from(customers)
    .where(eq(customers.id, fx.customer.id))
  await registerDevice({ userId: userId! }, { token, platform: 'android' })
  return { ...fx, userId: userId! }
}

beforeEach(() => usePushSender(null))
afterEach(() => {
  usePushSender(null)
  useClock(null)
})

const outbox = () => db.select().from(pushOutbox)

describe('order events', () => {
  test('placing an apartado queues "confirmado" for the customer device', async () => {
    const fx = await setup()
    const order = await fx.place(3)
    const rows = await outbox()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'order-placed',
      userId: fx.userId,
      data: { orderId: order.id },
    })
    const { sent, sender } = recorder()
    expect(await flushPushOutbox(sender)).toBe(1)
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe(token)
    expect(sent[0].title).toBe('Apartado confirmado')
    expect(sent[0].body).toContain('$30.00')
    expect(sent[0].data).toEqual({ orderId: order.id })
    expect((await outbox())[0].sentAt).not.toBeNull()
    // Flushing again sends nothing.
    expect(await flushPushOutbox(sender)).toBe(0)
    expect(sent).toHaveLength(1)
  })

  test('pickup queues "recogido"; a counter sale does not notify', async () => {
    const fx = await setup()
    const order = await fx.place(2)
    await pickupOrder(fx.staffA, order.id, { ...payCash, tenderedCents: 2000 })
    const kinds = (await outbox()).map((r) => r.kind).sort()
    expect(kinds).toEqual(['order-closed', 'order-placed'])
    await resetOutbox()
    await sellNow(
      fx.staffA,
      {
        warehouseId: fx.a.id,
        customerId: fx.customer.id,
        lines: [{ presentationId: fx.pieceId, quantity: 1 }],
        expectedTotalCents: 1000,
      },
      { ...payCash, tenderedCents: 1000 },
    )
    expect(await outbox()).toHaveLength(0)
  })

  test('a cancelled order notifies nothing beyond "confirmado"', async () => {
    const fx = await setup()
    const order = await fx.place(1)
    await cancelOrder(fx.staffA, order.id)
    expect((await outbox()).map((r) => r.kind)).toEqual(['order-placed'])
  })

  test('a customer without a login is skipped without error', async () => {
    useClock(() => new Date('2026-12-10T18:00:00Z'))
    await resetDatabase(db)
    const fx = await setupSales()
    await fx.place(1)
    expect(await outbox()).toHaveLength(0)
  })

  test('a rolled-back placement leaves no notification', async () => {
    const fx = await setup()
    const failure = await errorOf(() =>
      createOrder(fx.staffA, {
        warehouseId: fx.a.id,
        customerId: fx.customer.id,
        lines: [{ presentationId: fx.pieceId, quantity: 100_000 }],
      }),
    )
    expect(failure.code).toBe('conflict')
    expect(await outbox()).toHaveLength(0)
  })
})

async function resetOutbox() {
  await db.delete(pushOutbox)
}

describe('time-driven events', () => {
  test('"por vencer" goes out once, only inside the window, for pickup orders', async () => {
    const fx = await setup()
    await fx.place(1) // reserved 24h at 18:00Z → expires 2026-12-11T18:00Z
    await resetOutbox()
    const { sent, sender } = recorder()
    usePushSender(sender)

    useClock(() => new Date('2026-12-11T10:00:00Z')) // 8h left
    expect(await sweepOrderPushes(3)).toMatchObject({ reminded: 0 })

    useClock(() => new Date('2026-12-11T15:30:00Z')) // 2.5h left
    expect(await sweepOrderPushes(3)).toMatchObject({ reminded: 1, sent: 1 })
    expect(sent[0].title).toBe('Tu apartado está por vencer')
    expect(sent[0].body).toContain('3 horas')

    useClock(() => new Date('2026-12-11T16:30:00Z'))
    await sweepOrderPushes(3)
    expect(sent).toHaveLength(1)
    expect(await outbox()).toHaveLength(1)
  })

  test('"vencido" is sent by the sweep even if nobody touches the warehouse', async () => {
    const fx = await setup()
    const order = await fx.place(1)
    await resetOutbox()
    const { sent, sender } = recorder()
    usePushSender(sender)
    useClock(() => new Date('2026-12-11T18:30:00Z'))
    const result = await sweepOrderPushes(3)
    expect(result.expired).toBe(1)
    expect(sent.map((m) => m.title)).toEqual(['Apartado vencido'])
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id))
    expect(row.status).toBe('Vencido')
    // Already expired: nothing more on the next sweep.
    await sweepOrderPushes(3)
    expect(sent).toHaveLength(1)
  })
})

describe('incidents and registrations', () => {
  test('resolving an incident notifies the customer', async () => {
    const fx = await setup()
    const order = await fx.place(3)
    await pickupOrder(fx.staffA, order.id, { ...payCash, tenderedCents: 3000 })
    const [line] = await db
      .select()
      .from(orderLines)
      .where(eq(orderLines.orderId, order.id))
    const incident = await createIncident(
      { userId: fx.userId, customerId: fx.customer.id, customerName: 'x' },
      order.id,
      { lineId: line.id, type: 'Dañado', quantity: 1, description: 'Roto' },
      png,
      storage,
    )
    await resetOutbox()
    await resolveIncident(fx.staffA, incident.id, {
      resolution: 'Reposición',
      note: '',
    })
    const rows = await outbox()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'incident-resolved',
      data: { orderId: order.id },
    })
  })

  test('approving a registration pushes to the device that sent the request', async () => {
    const fx = await setup()
    const view = await submitRegistration(
      {
        businessName: 'Abarrotes Lupita',
        contactName: 'Lupita Pérez',
        phone: '722 123 4567',
        email: 'lupita@correo.test',
        address: 'Calle Hidalgo 34, Centro',
        warehouseId: fx.a.id,
        pushToken: 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]',
        pushPlatform: 'ios',
      },
      png,
      storage,
    )
    expect(await outbox()).toHaveLength(0)
    await approveRegistration(fx.staffA, view.id, {
      username: 'lupita',
      password: 'secreto-123',
    })
    const { sent, sender } = recorder()
    await flushPushOutbox(sender)
    expect(sent).toEqual([
      {
        to: 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]',
        title: 'Registro aprobado',
        body: 'Ya puedes iniciar sesión y hacer tus pedidos.',
        data: { registrationId: view.id },
      },
    ])
  })

  test('an invalid token never blocks the registration', async () => {
    const fx = await setup()
    const view = await submitRegistration(
      {
        businessName: 'Abarrotes Lupita',
        contactName: 'Lupita Pérez',
        phone: '722 123 4567',
        email: 'lupita@correo.test',
        address: 'Calle Hidalgo 34, Centro',
        warehouseId: fx.a.id,
        pushToken: 'not-a-token',
      },
      png,
      storage,
    )
    expect(view.status).toBe('Pendiente')
    expect(await db.select().from(pushDevices)).toHaveLength(1) // the customer's
  })
})

describe('delivery failures', () => {
  test('a failing sender never breaks the business action and the row is retried', async () => {
    const fx = await setup()
    const order = await fx.place(1)
    const failing: PushSender = {
      async send() {
        throw new Error('network down')
      },
    }
    const originalError = console.error
    console.error = () => {}
    try {
      expect(await flushPushOutbox(failing)).toBe(0)
    } finally {
      console.error = originalError
    }
    const [row] = await outbox()
    expect(row).toMatchObject({ sentAt: null, attempts: 1 })
    // The order is untouched and the next flush delivers it.
    expect((await db.select().from(orders))[0].id).toBe(order.id)
    const { sent, sender } = recorder()
    expect(await flushPushOutbox(sender)).toBe(1)
    expect(sent).toHaveLength(1)
  })

  test('DeviceNotRegistered disables the token and stops retrying', async () => {
    const fx = await setup()
    await fx.place(1)
    const { sender } = recorder(() => ({
      ok: false,
      error: 'DeviceNotRegistered',
    }))
    expect(await flushPushOutbox(sender)).toBe(0)
    const [device] = await db.select().from(pushDevices)
    expect(device.disabled).toBe(true)
    const [row] = await outbox()
    expect(row.abandonedAt).not.toBeNull()
    const again = recorder()
    expect(await flushPushOutbox(again.sender)).toBe(0)
    expect(again.sent).toHaveLength(0)
  })

  test('a signed-out device (disabled) receives nothing', async () => {
    const fx = await setup()
    await unregisterDevice({ userId: fx.userId }, token)
    await fx.place(1)
    const { sent, sender } = recorder()
    await flushPushOutbox(sender)
    expect(sent).toHaveLength(0)
    expect((await outbox())[0].abandonedAt).not.toBeNull()
  })
})

describe('devices', () => {
  test('a token moves to the latest signed-in user and is re-enabled', async () => {
    const fx = await setup()
    await unregisterDevice({ userId: fx.userId }, token)
    expect((await db.select().from(pushDevices))[0]).toMatchObject({
      disabled: true,
      userId: null,
    })
    await registerDevice({ userId: fx.userId }, { token, platform: 'ios' })
    const rows = await db.select().from(pushDevices)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      disabled: false,
      userId: fx.userId,
      platform: 'ios',
    })
  })

  test('unregister only affects the token of that user', async () => {
    await setup()
    await unregisterDevice({ userId: 'someone-else' }, token)
    expect((await db.select().from(pushDevices))[0].disabled).toBe(false)
  })
})

describe('expo sender', () => {
  test('posts batches with the optional bearer token and maps tickets', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = []
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      const body = JSON.parse(init.body as string) as Array<unknown>
      return Response.json({
        data: body.map((_, i) =>
          i === 0
            ? { status: 'ok', id: 'x' }
            : { status: 'error', details: { error: 'DeviceNotRegistered' } },
        ),
      })
    }) as unknown as typeof fetch
    const sender = createExpoSender('secret', fetcher)
    const tickets = await sender.send([
      { to: token, title: 'a', body: 'b', data: {} },
      { to: token, title: 'a', body: 'b', data: {} },
    ])
    expect(tickets).toEqual([
      { ok: true },
      { ok: false, error: 'DeviceNotRegistered' },
    ])
    expect(calls[0].url).toBe('https://exp.host/--/api/v2/push/send')
    expect(
      (calls[0].init.headers as Record<string, string>).authorization,
    ).toBe('Bearer secret')
  })
})

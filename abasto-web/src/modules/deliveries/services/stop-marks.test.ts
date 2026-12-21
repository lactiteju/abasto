import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { signIn } from '#/modules/access/lib/testing'
import {
  deliveryPlanStops,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import {
  markDelivered,
  placeDeliveryOrder,
} from '#/modules/deliveries/services/deliveries'
import {
  closeCashSession,
  openCashSession,
} from '#/modules/cash/services/cash-sessions'
import { cashMovements } from '#/modules/cash/db/schema'
import {
  markStopDelivered,
  markStopFailed,
  settleDeliveredStops,
} from '#/modules/deliveries/services/stop-marks'
import type { StopActor } from '#/modules/deliveries/services/stop-marks'
import {
  confirmPlan,
  getDeliveryPlan,
  proposePlan,
} from '#/modules/deliveries/services/delivery-plans'
import {
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { lots } from '#/modules/inventory/db/schema'
import { orders } from '#/modules/orders/db/schema'
import { cancelOrder } from '#/modules/orders/services/order-actions'
import {
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { createRider } from '#/modules/riders/services/riders'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import {
  grantStoreAccess,
  requireCustomer,
} from '#/modules/store/services/store-access'

const errorOf = (call: Promise<unknown>): Promise<Error & { code: string }> =>
  call.then(
    () => {
      throw new Error('Expected the call to be rejected.')
    },
    (error: Error & { code: string }) => error,
  )

beforeEach(() => {
  useClock(() => new Date())
  return resetDatabase(db)
})
afterEach(() => useClock(null))

const line = { type: 'LineString' as const, coordinates: [[-99, 19]] }
const calls: string[] = []
/** Reverses the input order so tests can see the provider order is applied. */
const fake: RoutingProvider = {
  optimize: async (_start, points) => {
    calls.push(`optimize:${points.length}`)
    return {
      order: points.map((_, i) => points.length - 1 - i),
      geometry: line,
      distanceKm: 10,
      durationMin: 20,
    }
  },
  follow: async (_start, points) => {
    calls.push(`follow:${points.length}`)
    return { geometry: line, distanceKm: 11, durationMin: 22 }
  },
}
beforeEach(() => {
  calls.length = 0
})

const warehouseAt = { latitude: 19.4326, longitude: -99.1332 }
const north = { latitude: 19.4426, longitude: -99.1332 }
const northB = { latitude: 19.4436, longitude: -99.1332 }
const south = { latitude: 19.4226, longitude: -99.1332 }
const southB = { latitude: 19.4216, longitude: -99.1332 }

async function setup() {
  const fx = await setupOrders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 100 })
  await grantStoreAccess(fx.owner, {
    customerId: fx.customer.id,
    email: 'norte@cliente.test',
    password: 'cliente-123',
  })
  const shopper = await requireCustomer(
    await signIn('norte@cliente.test', 'cliente-123'),
  )
  await setWarehouseDelivery(fx.owner, {
    warehouseId: fx.a.id,
    ...warehouseAt,
    rings: [{ maxKm: 8, feeCents: 2500 }],
  })
  await setDeliveryEnabled(fx.owner, true)
  const luis = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Luis',
  })
  const marta = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Marta',
  })
  const place = (point: { latitude: number; longitude: number }) =>
    placeDeliveryOrder(shopper, {
      warehouseId: fx.a.id,
      lines: [{ presentationId: fx.pieceId, quantity: 1 }],
      delivery: {
        address: 'Calle Hidalgo 34, Centro',
        references: '',
        phone: '5512345678',
        ...point,
      },
    })
  const orderIds = [
    await place(north),
    await place(northB),
    await place(south),
    await place(southB),
  ]
  const date = (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderIds[0]))
  )[0].deliveryDate
  return { ...fx, shopper, luis, marta, place, orderIds, date }
}
type Fx = Awaited<ReturnType<typeof setup>>

const propose = (fx: Fx, riderIds = [fx.luis.id, fx.marta.id]) =>
  proposePlan(
    fx.staffA,
    { warehouseId: fx.a.id, date: fx.date, riderIds },
    fake,
  )

async function confirmed(fx: Fx) {
  const draft = await propose(fx)
  return confirmPlan(fx.staffA, { planId: draft.id })
}
const staff = (fx: Fx): StopActor => ({ kind: 'staff', actor: fx.staffA })
const stopRow = async (id: string) =>
  (
    await db
      .select()
      .from(deliveryPlanStops)
      .where(eq(deliveryPlanStops.id, id))
  )[0]
const deliveryOf = async (orderId: string) =>
  (
    await db
      .select()
      .from(orderDeliveries)
      .where(eq(orderDeliveries.orderId, orderId))
  )[0]
const orderOf = async (orderId: string) =>
  (await db.select().from(orders).where(eq(orders.id, orderId)))[0]

describe('markStopDelivered', () => {
  test('posts cash and closes the order; the same mark id replays', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const stop = plan.runs[0].stops[0]
    const first = await markStopDelivered(staff(fx), {
      stopId: stop.id,
      markId: 'm-1',
      cashReportedCents: 1500,
    })
    expect(first).toMatchObject({
      status: 'Entregado',
      settled: true,
      replayed: false,
    })
    expect(await orderOf(stop.orderId)).toMatchObject({ status: 'Recogido' })
    expect(await deliveryOf(stop.orderId)).toMatchObject({
      status: 'Entregado',
    })
    expect(await stopRow(stop.id)).toMatchObject({
      cashReportedCents: 1500,
      markId: 'm-1',
    })
    const movements = await db.select().from(cashMovements)
    const again = await markStopDelivered(staff(fx), {
      stopId: stop.id,
      markId: 'm-1',
    })
    expect(again).toMatchObject({ status: 'Entregado', replayed: true })
    expect(await db.select().from(cashMovements)).toHaveLength(movements.length)
    const other = await errorOf(
      markStopDelivered(staff(fx), { stopId: stop.id, markId: 'm-2' }),
    )
    expect(other.code).toBe('conflict')
  })

  test('keeps the offline timestamp, capped at the server time', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const [a, b] = plan.runs[0].stops
    const past = new Date(Date.now() - 3_600_000)
    await markStopDelivered(staff(fx), {
      stopId: a.id,
      markId: 'a',
      markedAt: past,
    })
    expect((await stopRow(a.id)).markedAt?.getTime()).toBe(past.getTime())
    await markStopDelivered(staff(fx), {
      stopId: b.id,
      markId: 'b',
      markedAt: new Date(Date.now() + 86_400_000),
    })
    expect((await stopRow(b.id)).markedAt!.getTime()).toBeLessThanOrEqual(
      Date.now(),
    )
  })

  test('with the drawer closed it records the mark and settles later', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const stop = plan.runs[0].stops[0]
    await closeCashSession(fx.staffA, { warehouseId: fx.a.id, countedCents: 0 })
    const result = await markStopDelivered(staff(fx), {
      stopId: stop.id,
      markId: 'c',
    })
    expect(result).toMatchObject({ status: 'Entregado', settled: false })
    expect(await orderOf(stop.orderId)).toMatchObject({ status: 'Reservado' })
    expect(
      await db
        .select()
        .from(cashMovements)
        .where(eq(cashMovements.orderId, stop.orderId)),
    ).toHaveLength(0)
    expect(
      (await errorOf(settleDeliveredStops(fx.staffA, { planId: plan.id })))
        .message,
    ).toBe('Abre la caja antes de cobrar.')
    await openCashSession(fx.staffA, { warehouseId: fx.a.id, openingCents: 0 })
    expect(await settleDeliveredStops(fx.staffA, { planId: plan.id })).toEqual({
      settled: 1,
      remaining: 0,
    })
    expect(await orderOf(stop.orderId)).toMatchObject({ status: 'Recogido' })
    expect((await stopRow(stop.id)).settledAt).not.toBeNull()
    expect(await settleDeliveredStops(fx.staffA, { planId: plan.id })).toEqual({
      settled: 0,
      remaining: 0,
    })
  })
})

describe('markStopFailed', () => {
  test('reschedules: order back to the pool the next day, stop keeps its history', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const stop = plan.runs[0].stops[0]
    const result = await markStopFailed(staff(fx), {
      stopId: stop.id,
      markId: 'f1',
      reason: 'No estaba',
    })
    expect(result).toMatchObject({
      status: 'No entregado',
      resolution: 'Reprogramado',
    })
    expect(await orderOf(stop.orderId)).toMatchObject({ status: 'Reservado' })
    const delivery = await deliveryOf(stop.orderId)
    expect(delivery).toMatchObject({ status: 'Pendiente', riderId: null })
    expect(delivery.deliveryDate > fx.date).toBe(true)
    const next = await getDeliveryPlan(fx.staffA, {
      warehouseId: fx.a.id,
      date: delivery.deliveryDate,
    })
    expect(next.unplannedOrders.map((o) => o.orderId)).toContain(stop.orderId)
    // The rescheduled order can join the plan of its new day.
    const again = await proposePlan(
      fx.staffA,
      {
        warehouseId: fx.a.id,
        date: delivery.deliveryDate,
        riderIds: [fx.luis.id],
      },
      fake,
    )
    expect(again.runs[0].stops.map((s) => s.orderId)).toEqual([stop.orderId])
    expect(await stopRow(stop.id)).toMatchObject({
      status: 'No entregado',
      reason: 'No estaba',
    })
  })

  test('cancels and returns the stock; Otro keeps the note', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const stop = plan.runs[0].stops[0]
    const reservedBefore = (await db.select().from(lots))[0].reserved
    await markStopFailed(staff(fx), {
      stopId: stop.id,
      markId: 'f2',
      reason: 'Otro',
      note: 'Cambió de opinión',
      action: 'Cancelar',
    })
    expect(await orderOf(stop.orderId)).toMatchObject({ status: 'Cancelado' })
    expect(await deliveryOf(stop.orderId)).toMatchObject({
      status: 'Cancelado',
    })
    expect(await stopRow(stop.id)).toMatchObject({
      resolution: 'Cancelado',
      reason: 'Otro: Cambió de opinión',
    })
    expect((await db.select().from(lots))[0].reserved).toBeLessThan(
      reservedBefore,
    )
  })

  test('rejects an unknown reason and a draft plan', async () => {
    const fx = await setup()
    const draft = await propose(fx)
    const stop = draft.runs[0].stops[0]
    expect(
      (
        await errorOf(
          markStopFailed(staff(fx), {
            stopId: stop.id,
            markId: 'x',
            reason: 'Nada' as never,
          }),
        )
      ).code,
    ).toBe('invalid')
    expect(
      (
        await errorOf(
          markStopFailed(staff(fx), {
            stopId: stop.id,
            markId: 'x',
            reason: 'No quiso',
          }),
        )
      ).code,
    ).toBe('conflict')
  })
})

describe('authorization', () => {
  test('the stop rider may mark; another rider, other staff and customers may not', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const run = plan.runs.find((r) => r.riderId === fx.luis.id)!
    const [first, second] = run.stops
    const mine: StopActor = {
      kind: 'rider',
      riderId: fx.luis.id,
      userId: fx.staffA.userId,
    }
    const theirs: StopActor = {
      kind: 'rider',
      riderId: fx.marta.id,
      userId: fx.staffA.userId,
    }
    expect(
      (
        await errorOf(
          markStopDelivered(theirs, { stopId: first.id, markId: 'r' }),
        )
      ).code,
    ).toBe('forbidden')
    expect(
      (
        await errorOf(
          markStopDelivered(
            { kind: 'staff', actor: fx.managerB },
            { stopId: first.id, markId: 'r' },
          ),
        )
      ).code,
    ).toBe('forbidden')
    expect(
      await markStopDelivered(mine, { stopId: first.id, markId: 'r' }),
    ).toMatchObject({
      status: 'Entregado',
    })
    // A rider reschedules but cannot cancel.
    expect(
      (
        await errorOf(
          markStopFailed(mine, {
            stopId: second.id,
            markId: 'r2',
            reason: 'No quiso',
            action: 'Cancelar',
          }),
        )
      ).code,
    ).toBe('forbidden')
    expect(
      await markStopFailed(mine, {
        stopId: second.id,
        markId: 'r2',
        reason: 'No quiso',
      }),
    ).toMatchObject({ resolution: 'Reprogramado' })
  })
})

describe('cancelled after confirmation', () => {
  test('the stop becomes No entregado (cancelado)', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const stop = plan.runs[0].stops[0]
    await cancelOrder(fx.staffA, stop.orderId)
    expect(await stopRow(stop.id)).toMatchObject({
      status: 'No entregado',
      reason: 'Pedido cancelado',
      resolution: 'Cancelado',
    })
    expect(
      (
        await errorOf(
          markStopDelivered(staff(fx), { stopId: stop.id, markId: 'z' }),
        )
      ).code,
    ).toBe('conflict')
  })

  test('markDelivered from Repartos also closes the plan stop', async () => {
    const fx = await setup()
    const plan = await confirmed(fx)
    const stop = plan.runs[0].stops[0]
    await markDelivered(fx.staffA, stop.orderId)
    expect(await stopRow(stop.id)).toMatchObject({ status: 'Entregado' })
    expect((await stopRow(stop.id)).settledAt).not.toBeNull()
  })
})

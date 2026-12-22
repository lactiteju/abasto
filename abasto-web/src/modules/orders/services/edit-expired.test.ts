import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import {
  cancelOrder,
  pickupOrder,
} from '#/modules/orders/services/order-actions'
import { editReservedOrder } from '#/modules/orders/services/order-edit'
import { createOrder } from '#/modules/orders/services/orders'
import {
  errorOf,
  orderState,
  payCash,
  receive,
  setupOrders,
  useClock,
} from '#/modules/orders/services/testing'
import { reopenSale } from '#/modules/orders/services/reopen-sale'

beforeEach(() => resetDatabase(db))
afterEach(() => useClock(null))

const short = 'No hay suficiente existencia disponible de Leche entera 1L.'
const expiredLot =
  'Un lote de este pedido ya caducó. Cancélalo y crea un pedido nuevo.'

/** An order of 2 current pieces; 2 current and 10 expired ones are free. */
async function setup() {
  const fx = await setupOrders()
  const expired = await receive(fx, {
    productId: fx.milkBox.id,
    quantity: 10,
    expiresOn: '2020-01-01',
  })
  const current = await receive(fx, {
    productId: fx.milkBox.id,
    quantity: 4,
    expiresOn: '2099-01-01',
  })
  const order = await createOrder(fx.staffA, {
    warehouseId: fx.a.id,
    customerId: fx.customer.id,
    lines: [{ presentationId: fx.pieceId, quantity: 2 }],
  })
  const edit = (quantity: number, confirmExpired?: boolean) =>
    editReservedOrder(fx.staffA, {
      orderId: order.id,
      changes: [{ presentationId: fx.pieceId, quantity }],
      add: [],
      confirmExpired,
    })
  const stock = async () => {
    const { lots } = await orderState()
    const of = (id: string) => {
      const lot = lots.find((l) => l.id === id)!
      return [lot.onHand, lot.reserved]
    }
    return { expired: of(expired.id), current: of(current.id) }
  }
  return { fx, order, edit, stock }
}

async function rejects(run: () => Promise<unknown>, message: string) {
  const before = await orderState()
  expect(await errorOf(run)).toMatchObject({ code: 'conflict', message })
  expect(await orderState()).toEqual(before)
}

describe('past-expiry stock in a reserved order', () => {
  test('confirmed edit: current lots first, the expired lot covers the rest', async () => {
    const { edit, stock } = await setup()
    const edited = await edit(7, true)
    expect(edited).toMatchObject({ status: 'Reservado', totalCents: 7000 })
    expect(await stock()).toEqual({ expired: [10, 3], current: [4, 4] })
  })

  test('confirmed edit can add a box of the expired product', async () => {
    const { fx, order, stock } = await setup()
    const edited = await editReservedOrder(fx.staffA, {
      orderId: order.id,
      changes: [],
      add: [{ presentationId: fx.boxId, quantity: 1 }],
      confirmExpired: true,
    })
    expect(edited.lines).toHaveLength(2)
    expect(await stock()).toEqual({ expired: [10, 10], current: [4, 4] })
  })

  test('without confirmation, or beyond what is on hand, the edit is refused', async () => {
    const { edit } = await setup()
    await rejects(() => edit(7), short)
    await rejects(() => edit(15, true), short)
  })

  test('lowering gives the expired units back first', async () => {
    const { edit, stock } = await setup()
    await edit(7, true)
    await edit(5)
    expect(await stock()).toEqual({ expired: [10, 1], current: [4, 4] })
  })

  test('pickup needs its own confirmation and then takes every unit', async () => {
    const { fx, order, edit, stock } = await setup()
    await edit(7, true)
    await rejects(() => pickupOrder(fx.staffA, order.id, payCash), expiredLot)
    const picked = await pickupOrder(fx.staffA, order.id, payCash, {
      confirmExpired: true,
    })
    expect(picked).toMatchObject({ status: 'Recogido', totalCents: 7000 })
    expect(await stock()).toEqual({ expired: [7, 0], current: [0, 0] })
  })

  test('a reopened sale can be raised with expired units and delivered again', async () => {
    const { fx, order, edit, stock } = await setup()
    await pickupOrder(fx.staffA, order.id, payCash)
    await reopenSale(fx.owner, order.id)
    await edit(7, true)
    await pickupOrder(fx.staffA, order.id, payCash, { confirmExpired: true })
    expect(await stock()).toEqual({ expired: [7, 0], current: [0, 0] })
  })

  test('cancelling releases the expired units', async () => {
    const { fx, order, edit, stock } = await setup()
    await edit(7, true)
    await cancelOrder(fx.staffA, order.id)
    expect(await stock()).toEqual({ expired: [10, 0], current: [4, 0] })
  })
})

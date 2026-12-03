import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import {
  createSupplierOrder,
  getSupplierOrder,
  receiveSupplierOrder,
} from '#/modules/inventory/services/supplier-orders'
import {
  errorOf,
  setupSupplierOrders,
  supplierState,
} from '#/modules/inventory/services/supplier-testing'
import type { SupplierFixture } from '#/modules/inventory/services/supplier-testing'

beforeEach(() => resetDatabase(db))

/** 3 boxes + 5 pieces of milk (box of 12): 41 pieces ordered. */
async function pieceOrder(fx: SupplierFixture) {
  const created = await createSupplierOrder(fx.owner, {
    supplierId: fx.supplier.id,
    warehouseId: fx.a.id,
    lines: [{ productId: fx.milk.id, boxes: 3, pieces: 5 }],
  })
  return getSupplierOrder(fx.owner, created.id)
}

const receive = (
  fx: SupplierFixture,
  order: Awaited<ReturnType<typeof pieceOrder>>,
  amounts: Partial<{
    receivedBoxes: number
    receivedPieces: number
    damagedBoxes: number
    damagedPieces: number
  }>,
) =>
  receiveSupplierOrder(fx.owner, {
    purchaseId: order.id,
    lines: [
      {
        lineId: order.lines[0].id,
        receivedBoxes: 0,
        damagedBoxes: 0,
        noExpiry: true,
        ...amounts,
      },
    ],
  })

describe('receiving boxes plus loose pieces', () => {
  test('3 boxes + 5 pieces received in full leave nothing missing', async () => {
    const fx = await setupSupplierOrders()
    const order = await pieceOrder(fx)
    const result = await receive(fx, order, {
      receivedBoxes: 3,
      receivedPieces: 5,
    })
    expect(result.lots.map((lot) => lot.onHand)).toEqual([41])
    const state = await supplierState()
    expect(state.pendings).toEqual([])
    expect(state.lines[0]).toMatchObject({
      goodQuantity: 41,
      damagedQuantity: 0,
    })
  })

  test('missing is ordered pieces − received − damaged', async () => {
    const fx = await setupSupplierOrders()
    const order = await pieceOrder(fx)
    // 2 boxes + 6 pieces = 30 received, 1 box + 2 pieces = 14 damaged → 16 good, 11 missing.
    const result = await receive(fx, order, {
      receivedBoxes: 2,
      receivedPieces: 6,
      damagedBoxes: 1,
      damagedPieces: 2,
    })
    expect(result.lots.map((lot) => lot.onHand)).toEqual([16])
    const state = await supplierState()
    expect(
      state.pendings.map((row) => [row.type, row.quantity]).sort(),
    ).toEqual([
      ['damaged', 14],
      ['missing', 11],
    ])
    const detail = await getSupplierOrder(fx.owner, order.id)
    expect(detail.lines[0]).toMatchObject({
      goodQuantity: 16,
      damagedQuantity: 14,
      missingQuantity: 11,
    })
  })

  test('pieces alone, and more than ordered, enter as free stock', async () => {
    const fx = await setupSupplierOrders()
    const order = await pieceOrder(fx)
    const result = await receive(fx, order, { receivedPieces: 45 })
    expect(result.lots.map((lot) => lot.onHand)).toEqual([45])
    expect((await supplierState()).pendings).toEqual([])
  })

  test('refuses damaged above received and invalid pieces without changes', async () => {
    const fx = await setupSupplierOrders()
    const order = await pieceOrder(fx)
    const before = await supplierState()
    for (const amounts of [
      { receivedBoxes: 1, damagedPieces: 13 },
      { receivedBoxes: 1, receivedPieces: -1 },
      { receivedBoxes: 1, receivedPieces: 1.5 },
      { receivedBoxes: 1, damagedBoxes: 0, damagedPieces: 0.5 },
    ]) {
      const error = await errorOf(() => receive(fx, order, amounts))
      expect(error.code).toBe('invalid')
    }
    expect(await supplierState()).toEqual(before)
  })

  test('boxes only behave as before', async () => {
    const fx = await setupSupplierOrders()
    const created = await createSupplierOrder(fx.owner, {
      supplierId: fx.supplier.id,
      warehouseId: fx.a.id,
      lines: [{ productId: fx.milk.id, boxes: 4 }],
    })
    const order = await getSupplierOrder(fx.owner, created.id)
    const result = await receive(fx, order, {
      receivedBoxes: 3,
      damagedBoxes: 1,
    })
    expect(result.lots.map((lot) => lot.onHand)).toEqual([24])
    expect(
      (await supplierState()).pendings
        .map((row) => [row.type, row.quantity])
        .sort(),
    ).toEqual([
      ['damaged', 12],
      ['missing', 12],
    ])
  })
})

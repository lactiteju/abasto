import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import {
  createSupplierOrder,
  getSupplierOrder,
  receiveSupplierOrder,
} from '#/modules/inventory/services/supplier-orders'
import { listSupplierPendings } from '#/modules/inventory/services/supplier-pendings'
import {
  errorOf,
  lineFor,
  setupSupplierOrders,
  supplierState,
} from '#/modules/inventory/services/supplier-testing'
import type { SupplierFixture } from '#/modules/inventory/services/supplier-testing'

beforeEach(() => resetDatabase(db))

async function milkOrder(fx: SupplierFixture, boxes: number) {
  const created = await createSupplierOrder(fx.owner, {
    supplierId: fx.supplier.id,
    warehouseId: fx.a.id,
    lines: [lineFor(fx.milk, boxes)],
  })
  return getSupplierOrder(fx.owner, created.id)
}

type Order = Awaited<ReturnType<typeof milkOrder>>

const lineOf = (order: Order, receivedBoxes: number) => ({
  lineId: order.lines[0].id,
  receivedBoxes,
  damagedBoxes: 0,
  noExpiry: true,
})

/** Receives `receivedBoxes` of the first line as the owner, nothing damaged. */
const receive = (fx: SupplierFixture, order: Order, receivedBoxes: number) =>
  receiveSupplierOrder(fx.owner, {
    purchaseId: order.id,
    lines: [lineOf(order, receivedBoxes)],
  })

describe('extras by boxes plus loose pieces', () => {
  test('2 boxes + 3 pieces of an unordered product enter as 15 pieces at their cost', async () => {
    const fx = await setupSupplierOrders()
    const order = await milkOrder(fx, 1)
    const result = await receiveSupplierOrder(fx.owner, {
      purchaseId: order.id,
      lines: [lineOf(order, 1)],
      extras: [
        {
          productId: fx.free.id,
          boxes: 2,
          pieces: 3,
          listPricePerPiece: 5000,
          noExpiry: true,
        },
      ],
    })
    // Box of 6 at 0.5000 a piece: 15 pieces cost 7.50.
    expect(result.lots[1]).toMatchObject({
      receivedQuantity: 15,
      receivedCostCents: 750,
      onHand: 15,
    })
    const stored = await getSupplierOrder(fx.owner, order.id)
    const extra = stored.lines.find((line) => line.productId === fx.free.id)
    expect(extra).toMatchObject({ ordered: false, quantity: 15 })
  })

  test('loose pieces alone are valid; zero boxes and zero pieces are not', async () => {
    const fx = await setupSupplierOrders()
    const order = await milkOrder(fx, 1)
    const input = (boxes: number, pieces?: number) => ({
      purchaseId: order.id,
      lines: [lineOf(order, 1)],
      extras: [{ productId: fx.free.id, boxes, pieces, noExpiry: true }],
    })
    const before = await supplierState()
    for (const [boxes, pieces] of [
      [0, 0],
      [0, undefined],
      [1, -1],
      [1, 1.5],
    ] as const) {
      const error = await errorOf(() =>
        receiveSupplierOrder(fx.owner, input(boxes, pieces)),
      )
      expect(error.code).toBe('invalid')
    }
    expect(await supplierState()).toEqual(before)
    const result = await receiveSupplierOrder(fx.owner, input(0, 4))
    expect(result.lots[1]).toMatchObject({ receivedQuantity: 4 })
  })
})

describe('replacements by boxes plus loose pieces', () => {
  test('1 box + 4 pieces settle 16 of the 36 pieces owed and leave 20', async () => {
    const fx = await setupSupplierOrders()
    await receive(fx, await milkOrder(fx, 10), 7)
    const balance = (await listSupplierPendings(fx.owner, fx.supplier.id))
      .restock[0]
    expect(balance.owedQuantity).toBe(36)
    const second = await milkOrder(fx, 1)
    const result = await receiveSupplierOrder(fx.owner, {
      purchaseId: second.id,
      lines: [lineOf(second, 1)],
      replacements: [
        { pendingId: balance.pendingId, boxes: 1, pieces: 4, noExpiry: true },
      ],
    })
    expect(result.replacementLots[0]).toMatchObject({
      receivedQuantity: 16,
      onHand: 16,
    })
    const after = (await listSupplierPendings(fx.owner, fx.supplier.id))
      .restock[0]
    expect([after.owedQuantity, after.owedBoxes]).toEqual([20, 1])
  })

  test('more than owed is refused and changes nothing', async () => {
    const fx = await setupSupplierOrders()
    await receive(fx, await milkOrder(fx, 10), 7)
    const balance = (await listSupplierPendings(fx.owner, fx.supplier.id))
      .restock[0]
    const second = await milkOrder(fx, 1)
    const before = await supplierState()
    const error = await errorOf(() =>
      receiveSupplierOrder(fx.owner, {
        purchaseId: second.id,
        lines: [lineOf(second, 1)],
        replacements: [
          { pendingId: balance.pendingId, boxes: 3, pieces: 1, noExpiry: true },
        ],
      }),
    )
    expect(error.message).toBe(
      'Las cajas de reposición superan el saldo del proveedor.',
    )
    expect(await supplierState()).toEqual(before)
  })
})

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { products } from '#/modules/catalog/db/schema'
import {
  lots,
  purchaseLines,
  purchases,
  stockMovements,
} from '#/modules/inventory/db/schema'
import { createPurchase } from '#/modules/inventory/services/purchases'
import {
  errorOf,
  setupReports,
  useClock,
} from '#/modules/reports/services/testing'
import type { ReportsFixture } from '#/modules/reports/services/testing'
import {
  getInventoryAtCost,
  getSupplierEntries,
} from '#/modules/reports/services/supplier-stock'
import { cancelTransfer } from '#/modules/transfers/services/transfer-cancel'
import { dispatchTransfer } from '#/modules/transfers/services/transfer-dispatch'
import { receiveTransfer } from '#/modules/transfers/services/transfer-receive'
import { transferLines } from '#/modules/transfers/db/schema'

beforeEach(async () => {
  await resetDatabase(db)
  useClock(() => new Date('2026-12-05T18:00:00Z'))
})
afterEach(() => useClock(null))

const forbidden = 'No tienes permiso para esta acción.'

/**
 * A purchase that entered at `at`. The ledger is append-only and stamps real
 * time, so its trigger is off only while the movement is dated.
 */
async function entry(
  fx: ReportsFixture,
  at: string,
  quantity: number,
  totalCostCents: number,
  options: { warehouseId?: string; reference?: string } = {},
) {
  const purchase = await createPurchase(fx.owner, {
    supplierId: fx.supplier.id,
    warehouseId: options.warehouseId ?? fx.a.id,
    reference: options.reference,
    purchasedOn: '2026-11-01',
    lines: [{ productId: fx.milkBox.id, quantity, totalCostCents }],
  })
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`)
    await tx.execute(
      sql`update stock_movements set created_at = ${at}::timestamp where reference = ${purchase.id}`,
    )
  })
  return purchase.lots[0]
}

/** A stock change of a lot dated `at`, with its cached quantity. */
async function change(
  fx: ReportsFixture,
  lot: { id: string },
  type: 'loss' | 'transfer_in',
  quantity: number,
  at: string,
) {
  const [row] = await db
    .update(lots)
    .set({ onHand: sql`${lots.onHand} + ${quantity}` })
    .where(sql`${lots.id} = ${lot.id}`)
    .returning()
  await db.insert(stockMovements).values({
    lotId: lot.id,
    productId: row.productId,
    warehouseId: row.warehouseId,
    type,
    quantity,
    actorId: fx.owner.userId,
    createdAt: new Date(at),
  })
}

/**
 * A transfer of milk dispatched and, unless told otherwise, received; its
 * movements are dated `at` as `entry` does.
 */
async function transfer(
  fx: ReportsFixture,
  at: string,
  quantity: number,
  options: {
    from?: string
    to?: string
    received?: number
    outcome?: 'received' | 'cancelled' | 'in transit'
  } = {},
) {
  const { from = fx.b.id, to = fx.a.id, outcome = 'received' } = options
  const { id } = await dispatchTransfer(fx.owner, {
    fromWarehouseId: from,
    toWarehouseId: to,
    items: [{ productId: fx.milkBox.id, quantity }],
  })
  if (outcome === 'cancelled') {
    await cancelTransfer(fx.owner, { transferId: id })
  }
  if (outcome === 'received') {
    const [line] = await db
      .select()
      .from(transferLines)
      .where(sql`${transferLines.transferId} = ${id}`)
    await receiveTransfer(fx.owner, {
      transferId: id,
      lines: [
        { lineId: line.id, receivedQuantity: options.received ?? quantity },
      ],
    })
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`)
    await tx.execute(
      sql`update stock_movements set created_at = ${at}::timestamp where reference = ${id}`,
    )
  })
}

/** An order of 10.00 with a 1.00 discount, created on November 28. */
async function order(
  fx: ReportsFixture,
  values: Partial<typeof purchases.$inferInsert>,
) {
  const [row] = await db
    .insert(purchases)
    .values({
      supplierId: fx.supplier.id,
      warehouseId: fx.a.id,
      purchasedOn: '2026-11-28',
      createdBy: fx.owner.userId,
      createdAt: new Date('2026-11-28T18:00:00Z'),
      discountCents: 100,
      ...values,
    })
    .returning()
  await db.insert(purchaseLines).values({
    purchaseId: row.id,
    productId: fx.milkBox.id,
    quantity: 12,
    totalCostCents: 1000,
  })
}

describe('getSupplierEntries', () => {
  const november = { from: '2026-11-01', to: '2026-11-30' }

  test('carries the stock before the range and adds one column per delivery', async () => {
    const fx = await setupReports()
    const first = await entry(fx, '2026-10-20 18:00', 36, 3600)
    await change(fx, first, 'loss', -12, '2026-10-25T18:00:00Z')
    // 23:30 of October 31 in Mexico City is already November in UTC.
    await entry(fx, '2026-11-01 05:30', 12, 1200)
    await entry(fx, '2026-11-18 16:00', 24, 2400, { reference: 'F-1' })
    await entry(fx, '2026-11-18 20:00', 6, 600, { reference: 'F-2' })
    await entry(fx, '2026-12-01 18:00', 120, 12000)
    // Losses are not entries, nor is a stock movement without its transfer.
    await change(fx, first, 'loss', -12, '2026-11-20T18:00:00Z')
    await change(fx, first, 'transfer_in', 12, '2026-11-21T18:00:00Z')

    const report = await getSupplierEntries(fx.owner, {
      ...november,
      warehouseId: fx.a.id,
    })
    expect(report.openingDay).toBe('2026-10-31')
    expect(
      report.deliveries.map(({ kind, day, label, boxes }) => [
        kind,
        day,
        label,
        boxes,
      ]),
    ).toEqual([
      ['supplier', '2026-11-18', 'F-1', 2],
      ['supplier', '2026-11-18', 'F-2', 0.5],
    ])
    expect(report.rows).toEqual([
      {
        productId: fx.milkBox.id,
        name: fx.milkBox.name,
        sku: fx.milkBox.sku,
        boxFactor: 12,
        openingBoxes: 3,
        boxes: [2, 0.5],
        totalBoxes: 5.5,
      },
    ])
    expect(report.totals).toEqual({ openingBoxes: 3, totalBoxes: 5.5 })
  })

  test('covers only the warehouses and supplier asked for', async () => {
    const fx = await setupReports()
    await entry(fx, '2026-11-10 18:00', 12, 1200)
    await entry(fx, '2026-11-11 18:00', 24, 2400, { warehouseId: fx.b.id })
    const all = await getSupplierEntries(fx.owner, november)
    expect(all.totals.totalBoxes).toBe(3)
    const own = await getSupplierEntries(fx.managerB, november)
    expect(own.totals.totalBoxes).toBe(2)
    expect(own.deliveries).toHaveLength(1)
    expect(
      (
        await errorOf(() =>
          getSupplierEntries(fx.managerB, {
            ...november,
            warehouseId: fx.a.id,
          }),
        )
      ).message,
    ).toBe(forbidden)
    await db
      .update(products)
      .set({ supplierId: fx.supplier.id })
      .where(sql`${products.id} = ${fx.milkBox.id}`)
    const known = await getSupplierEntries(fx.owner, {
      ...november,
      supplierId: fx.supplier.id,
    })
    expect(known.totals.totalBoxes).toBe(3)
    const stranger = await getSupplierEntries(fx.owner, {
      ...november,
      supplierId: fx.a.id,
    })
    expect(stranger.rows).toEqual([])
    expect(stranger.deliveries).toEqual([])
  })
})

describe('getSupplierEntries with transfers', () => {
  const november = { from: '2026-11-01', to: '2026-11-30' }
  const columns = (report: Awaited<ReturnType<typeof getSupplierEntries>>) =>
    report.deliveries.map(({ kind, day, label, warehouse, boxes }) => [
      kind,
      day,
      label,
      warehouse,
      boxes,
    ])

  /** 4 boxes bought in B (Nov 5) and one in A on Nov 10 and two on Nov 20. */
  async function stocked() {
    const fx = await setupReports()
    await entry(fx, '2026-11-05 18:00', 48, 4800, { warehouseId: fx.b.id })
    await entry(fx, '2026-11-10 18:00', 12, 1200, { reference: 'F-1' })
    await entry(fx, '2026-11-20 18:00', 24, 2400, { reference: 'F-2' })
    return fx
  }

  test('adds what arrived from a warehouse outside the report, in order', async () => {
    const fx = await stocked()
    const before = await getSupplierEntries(fx.owner, november)
    // 2 boxes sent, 1.5 arrived; two dispatches of one day share a column.
    await transfer(fx, '2026-11-12 18:00', 12, { received: 6 })
    await transfer(fx, '2026-11-12 20:00', 12)

    const own = await getSupplierEntries(fx.owner, {
      ...november,
      warehouseId: fx.a.id,
    })
    expect(columns(own)).toEqual([
      ['supplier', '2026-11-10', 'F-1', fx.a.name, 1],
      ['transfer', '2026-11-12', `Traspaso de ${fx.b.name}`, fx.a.name, 1.5],
      ['supplier', '2026-11-20', 'F-2', fx.a.name, 2],
    ])
    expect(
      own.rows.map(({ boxes, totalBoxes }) => [boxes, totalBoxes]),
    ).toEqual([[[1, 1.5, 2], 4.5]])
    expect(own.totals).toEqual({ openingBoxes: 0, totalBoxes: 4.5 })

    // Across every warehouse the stock only changed place.
    const all = await getSupplierEntries(fx.owner, november)
    expect(all.deliveries.every(({ kind }) => kind === 'supplier')).toBe(true)
    expect(all.totals).toEqual(before.totals)
  })

  test('lists a product that only arrived by transfer, one column per origin and destination', async () => {
    const fx = await setupReports()
    await entry(fx, '2026-11-05 18:00', 24, 2400)
    await transfer(fx, '2026-11-08 18:00', 12, { from: fx.a.id, to: fx.b.id })
    const report = await getSupplierEntries(fx.managerB, november)
    expect(columns(report)).toEqual([
      ['transfer', '2026-11-08', `Traspaso de ${fx.a.name}`, fx.b.name, 1],
    ])
    expect(report.rows.map((row) => [row.productId, row.totalBoxes])).toEqual([
      [fx.milkBox.id, 1],
    ])
  })

  test('leaves out cancelled, in-transit and out-of-range transfers', async () => {
    const fx = await stocked()
    await transfer(fx, '2026-11-12 18:00', 12, { outcome: 'cancelled' })
    await transfer(fx, '2026-11-13 18:00', 12, { outcome: 'in transit' })
    await transfer(fx, '2026-12-01 18:00', 12)
    const report = await getSupplierEntries(fx.owner, {
      ...november,
      warehouseId: fx.a.id,
    })
    expect(report.deliveries.map(({ label }) => label)).toEqual(['F-1', 'F-2'])
    expect(report.totals.totalBoxes).toBe(3)
  })

  test('filters transferred products by supplier', async () => {
    const fx = await stocked()
    await transfer(fx, '2026-11-12 18:00', 12)
    await db
      .update(products)
      .set({ supplierId: fx.supplier.id })
      .where(sql`${products.id} = ${fx.milkBox.id}`)
    const filters = { ...november, warehouseId: fx.a.id }
    const known = await getSupplierEntries(fx.owner, {
      ...filters,
      supplierId: fx.supplier.id,
    })
    expect(known.totals.totalBoxes).toBe(4)
    const stranger = await getSupplierEntries(fx.owner, {
      ...filters,
      supplierId: fx.a.id,
    })
    expect(stranger.deliveries).toEqual([])
    expect(stranger.rows).toEqual([])
  })
})

describe('getInventoryAtCost', () => {
  test('values the stock of the cut day at the cost of its lots', async () => {
    const fx = await setupReports()
    const first = await entry(fx, '2026-11-02 18:00', 24, 2400)
    await entry(fx, '2026-11-03 18:00', 12, 1500)
    await entry(fx, '2026-11-10 18:00', 12, 9999, { warehouseId: fx.b.id })
    await change(fx, first, 'loss', -12, '2026-11-20T18:00:00Z')
    await change(fx, first, 'loss', -12, '2026-12-02T18:00:00Z')

    const one = await getInventoryAtCost(fx.owner, {
      day: '2026-11-30',
      warehouseId: fx.a.id,
    })
    expect(one.rows).toEqual([
      {
        productId: fx.milkBox.id,
        name: fx.milkBox.name,
        sku: fx.milkBox.sku,
        boxes: 2,
        costPerBoxCents: 1350,
        valueCents: 2700,
      },
    ])
    expect(one.totals).toEqual({ boxes: 2, valueCents: 2700 })
    expect(one.warehouse).toBe(fx.a.name)
    expect(one.otherWarehouses).toEqual([{ name: fx.b.name, valueCents: 9999 }])
    expect(one.grandTotalCents).toBe(12_699)

    const all = await getInventoryAtCost(fx.owner, { day: '2026-11-30' })
    expect(all.warehouse).toBeNull()
    expect(all.totals).toEqual({ boxes: 3, valueCents: 12_699 })
    // The breakdown is already inside the table: it is not added again.
    expect(all.otherWarehouses).toEqual([
      { name: fx.a.name, valueCents: 2700 },
      { name: fx.b.name, valueCents: 9999 },
    ])
    expect(all.grandTotalCents).toBe(12_699)
  })

  test('rounds what is left of a lot to the nearest cent', async () => {
    const fx = await setupReports()
    const lot = await entry(fx, '2026-11-02 18:00', 12, 1000)
    await change(fx, lot, 'loss', -1, '2026-11-03T18:00:00Z')
    const report = await getInventoryAtCost(fx.owner, { day: '2026-11-30' })
    expect(report.totals).toEqual({ boxes: 0.92, valueCents: 917 })
  })

  test('adds the orders still on their way on the cut day', async () => {
    const fx = await setupReports()
    const received = {
      status: 'Recibido',
      receivedBy: fx.owner.userId,
    } as const
    await order(fx, { reference: 'WAITING', expectedOn: '2026-12-01' })
    await order(fx, {
      ...received,
      reference: 'LATER',
      warehouseId: fx.b.id,
      receivedAt: new Date('2026-12-02T18:00:00Z'),
    })
    await order(fx, {
      ...received,
      reference: 'DONE',
      receivedAt: new Date('2026-11-29T18:00:00Z'),
    })
    await order(fx, { reference: 'CANCELLED', status: 'Cancelado' })
    await order(fx, {
      reference: 'NEW',
      createdAt: new Date('2026-12-03T18:00:00Z'),
    })
    const report = await getInventoryAtCost(fx.owner, {
      day: '2026-11-30',
      warehouseId: fx.a.id,
    })
    expect(report.pendingOrders).toEqual([
      {
        code: 'WAITING',
        warehouse: fx.a.name,
        expectedOn: '2026-12-01',
        valueCents: 900,
      },
      {
        code: 'LATER',
        warehouse: fx.b.name,
        expectedOn: null,
        valueCents: 900,
      },
    ])
    expect(report.grandTotalCents).toBe(1800)
  })

  test('refuses future days and warehouses of others; a manager sees only theirs', async () => {
    const fx = await setupReports()
    await entry(fx, '2026-11-02 18:00', 12, 1200)
    expect(
      (await errorOf(() => getInventoryAtCost(fx.owner, { day: '2026-12-06' })))
        .message,
    ).toBe('Elige fechas que no sean futuras.')
    expect(
      (
        await errorOf(() =>
          getInventoryAtCost(fx.managerB, {
            day: '2026-11-30',
            warehouseId: fx.a.id,
          }),
        )
      ).message,
    ).toBe(forbidden)
    const own = await getInventoryAtCost(fx.managerB, {
      day: '2026-11-30',
      warehouseId: fx.b.id,
    })
    expect(own.rows).toEqual([])
    expect(own.otherWarehouses).toEqual([])
    expect(own.grandTotalCents).toBe(0)
  })
})

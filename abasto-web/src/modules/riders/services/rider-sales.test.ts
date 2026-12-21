import { beforeEach, describe, expect, test } from 'bun:test'
import { count } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { cashMovements } from '#/modules/cash/db/schema'
import { saveCommercialRules } from '#/modules/customers/services/commercial-rules'
import { stockMovements } from '#/modules/inventory/db/schema'
import { assignRider } from '#/modules/riders/services/assignments'
import type { SignedRider } from '#/modules/riders/services/rider-access'
import {
  assignmentSalesTotals,
  createRiderSale,
  getRiderLoad,
  listRiderCustomers,
  listRiderSales,
} from '#/modules/riders/services/rider-sales'
import {
  receive,
  setupRiders,
} from '#/modules/riders/services/testing'

beforeEach(() => resetDatabase(db))

const errorOf = (call: Promise<unknown>): Promise<Error & { code: string }> =>
  call.then(
    () => {
      throw new Error('Expected the call to be rejected.')
    },
    (error: Error & { code: string }) => error,
  )

async function setup() {
  const fx = await setupRiders()
  await receive(fx, { productId: fx.milkBox.id, quantity: 300 })
  const assignment = await assignRider(fx.staffA, {
    riderId: fx.rider.id,
    lines: [{ productId: fx.milkBox.id, boxes: 2, units: 6 }], // 30 units
  })
  const rider: SignedRider = {
    userId: 'u-rider',
    riderId: fx.rider.id,
    riderName: 'Luis',
    warehouseId: fx.a.id,
    warehouseName: fx.a.name,
  }
  return { fx, assignment, rider }
}

describe('rider sales', () => {
  test('load shows remaining units and prices; sales reduce it', async () => {
    const { fx, rider } = await setup()
    const before = await getRiderLoad(rider)
    expect(before.items[0]).toMatchObject({
      assignedQuantity: 30,
      remainingQuantity: 30,
    })
    expect(before.items[0].presentations.map((p) => p.priceCents).sort()).toEqual(
      [1000, 12000],
    )
    const sale = await createRiderSale(rider, {
      saleId: 's1',
      lines: [
        { presentationId: fx.boxId, quantity: 1 },
        { presentationId: fx.pieceId, quantity: 3 },
      ],
      cashReceivedCents: 20000,
    })
    expect(sale).toMatchObject({
      totalCents: 15000,
      changeCents: 5000,
      customerName: 'Público general',
      replayed: false,
    })
    expect((await getRiderLoad(rider)).items[0].remainingQuantity).toBe(15)
    const today = await listRiderSales(rider)
    expect(today.totalCents).toBe(15000)
    expect(today.sales).toHaveLength(1)
  })

  test('is idempotent by saleId and never posts cash or stock', async () => {
    const { fx, rider } = await setup()
    const cash = (await db.select({ n: count() }).from(cashMovements))[0].n
    const stock = (await db.select({ n: count() }).from(stockMovements))[0].n
    const input = {
      saleId: 'same',
      lines: [{ presentationId: fx.pieceId, quantity: 2 }],
      cashReceivedCents: 2000,
    }
    const first = await createRiderSale(rider, input)
    const again = await createRiderSale(rider, input)
    expect(again).toMatchObject({ id: first.id, replayed: true })
    expect((await listRiderSales(rider)).sales).toHaveLength(1)
    expect((await db.select({ n: count() }).from(cashMovements))[0].n).toBe(cash)
    expect((await db.select({ n: count() }).from(stockMovements))[0].n).toBe(stock)
  })

  test('refuses more than what is left, short cash and a missing load', async () => {
    const { fx, rider } = await setup()
    const over = await errorOf(
      createRiderSale(rider, {
        saleId: 'o',
        lines: [{ presentationId: fx.boxId, quantity: 3 }],
        cashReceivedCents: 99999,
      }),
    )
    expect(over.code).toBe('conflict')
    const short = await errorOf(
      createRiderSale(rider, {
        saleId: 'c',
        lines: [{ presentationId: fx.pieceId, quantity: 2 }],
        cashReceivedCents: 1999,
      }),
    )
    expect(short.code).toBe('invalid')
    const idle = await errorOf(
      createRiderSale(
        { ...rider, riderId: fx.other.id },
        {
          saleId: 'x',
          lines: [{ presentationId: fx.pieceId, quantity: 1 }],
          cashReceivedCents: 1000,
        },
      ),
    )
    expect(idle.code).toBe('conflict')
    expect((await listRiderSales(rider)).sales).toHaveLength(0)
  })

  test('applies the customer rules at sale time and freezes the price', async () => {
    const { fx, rider } = await setup()
    await saveCommercialRules(fx.owner, fx.customer.id, [
      { presentationId: fx.pieceId, minQuantity: 1, discountBps: 1000 },
    ])
    const customers = await listRiderCustomers(rider, 'norte')
    expect(customers[0]).toMatchObject({ id: fx.customer.id })
    expect(customers[0].rules).toHaveLength(1)
    const sale = await createRiderSale(rider, {
      saleId: 'c1',
      customerId: fx.customer.id,
      lines: [{ presentationId: fx.pieceId, quantity: 2 }],
      cashReceivedCents: 2000,
    })
    expect(sale.lines[0]).toMatchObject({
      listPriceCents: 1000,
      unitPriceCents: 900,
      lineCents: 1800,
    })
    await saveCommercialRules(fx.owner, fx.customer.id, [])
    expect((await listRiderSales(rider)).sales[0].lines[0].unitPriceCents).toBe(900)
    const totals = await assignmentSalesTotals(db, sale.assignmentId)
    expect(totals).toMatchObject({ cashCents: 1800, count: 1 })
    expect(totals.soldByProduct.get(fx.milkBox.id)).toBe(2)
  })

  test('customers of other warehouses are refused', async () => {
    const { fx, rider } = await setup()
    const error = await errorOf(
      createRiderSale(rider, {
        saleId: 'z',
        customerId: '00000000-0000-4000-8000-000000000000',
        lines: [{ presentationId: fx.pieceId, quantity: 1 }],
        cashReceivedCents: 1000,
      }),
    )
    expect(error.code).toBe('not_found')
  })
})

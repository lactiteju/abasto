import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { createCustomer } from '#/modules/customers/services/customers'
import {
  assignRider,
  settleAssignment,
} from '#/modules/riders/services/assignments'
import { createRider } from '#/modules/riders/services/riders'
import {
  getSalesByProduct,
  listReportCustomers,
} from '#/modules/reports/services/sales-by-product'
import {
  errorOf,
  receive,
  setupReports,
  useClock,
} from '#/modules/reports/services/testing'

beforeEach(() => resetDatabase(db))
afterEach(() => useClock(null))

const wide = { from: '2026-11-01', to: '2026-11-30' }
const forbidden = 'No tienes permiso para esta acción.'

/** Stock in both warehouses, a counter sale in A (customer) and one in B, and a settled delivery in A. */
async function sales() {
  const fx = await setupReports()
  await receive(fx, {
    productId: fx.milkBox.id,
    quantity: 100,
    totalCostCents: 5000,
  })
  await receive(fx, {
    productId: fx.milkBox.id,
    warehouseId: fx.b.id,
    quantity: 100,
    totalCostCents: 5000,
  })
  await fx.sell({ at: '2026-11-02T18:00:00Z', quantity: 18 }) // 18000, cost 900, 1.5 boxes
  await fx.sell({
    at: '2026-11-03T18:00:00Z',
    quantity: 6,
    warehouseId: fx.b.id,
  }) // 6000, cost 300, 0.5 boxes
  const rider = await createRider(fx.owner, {
    warehouseId: fx.a.id,
    name: 'Luis',
  })
  useClock(() => new Date('2026-11-04T18:00:00Z'))
  const assignment = await assignRider(fx.staffA, {
    riderId: rider.id,
    lines: [{ productId: fx.milkBox.id, boxes: 0, units: 24 }],
  })
  // 4 come back: 20 sold = 20000, cost 1000, 1.67 boxes.
  await settleAssignment(fx.staffA, {
    assignmentId: assignment.id,
    deliveredCents: 20_000,
    lines: [{ lineId: assignment.lines[0].id, boxes: 0, units: 4 }],
  })
  useClock(() => new Date('2026-11-30T18:00:00Z'))
  return fx
}

describe('getSalesByProduct', () => {
  test('Todos: counter, store and rider sales per product with totals', async () => {
    const fx = await sales()
    const report = await getSalesByProduct(fx.owner, wide)
    expect(report.filters).toEqual({
      ...wide,
      warehouse: null,
      customer: null,
      supplier: null,
    })
    expect(report.rows).toEqual([
      {
        productId: fx.milkBox.id,
        sku: 'LEC-9',
        name: 'Leche entera 1L',
        boxes: 3.67,
        revenueCents: 44_000,
        profitCents: 44_000 - 2200,
      },
    ])
    expect(report.totals).toEqual({
      boxes: 3.67,
      revenueCents: 44_000,
      profitCents: 41_800,
    })
  })

  test('filters by warehouse and names it', async () => {
    const fx = await sales()
    const inB = await getSalesByProduct(fx.owner, {
      ...wide,
      warehouseId: fx.b.id,
    })
    expect(inB.filters.warehouse).toBe('Almacén B')
    expect(inB.totals).toEqual({
      boxes: 0.5,
      revenueCents: 6000,
      profitCents: 5700,
    })
  })

  test('filters by supplier; a supplier without sales has no rows', async () => {
    const fx = await sales()
    const alpura = await getSalesByProduct(fx.owner, {
      ...wide,
      supplierId: fx.supplier.id,
    })
    expect(alpura.filters.supplier).toBe('Alpura')
    expect(alpura.totals.revenueCents).toBe(44_000)
    const cola = await getSalesByProduct(fx.owner, {
      ...wide,
      supplierId: fx.cocaCola.id,
    })
    expect(cola.rows).toEqual([])
    expect(cola.totals).toEqual({ boxes: 0, revenueCents: 0, profitCents: 0 })
  })

  test('a customer keeps its orders and leaves rider sales out', async () => {
    const fx = await sales()
    const other = await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Tienda Sur',
    })
    const mine = await getSalesByProduct(fx.owner, {
      ...wide,
      customerId: fx.customer.id,
    })
    expect(mine.filters.customer).toBe('Distribuidora Norte')
    // Both counter sales belong to the fixture customer; the delivery has none.
    expect(mine.totals.revenueCents).toBe(24_000)
    const none = await getSalesByProduct(fx.owner, {
      ...wide,
      customerId: other.id,
    })
    expect(none.rows).toEqual([])
  })

  test('respects the range', async () => {
    const fx = await sales()
    const first = await getSalesByProduct(fx.owner, {
      from: '2026-11-02',
      to: '2026-11-02',
    })
    expect(first.totals).toMatchObject({ boxes: 1.5, revenueCents: 18_000 })
  })

  test('refuses bad ranges and unknown filters', async () => {
    const fx = await sales()
    const invalid = (input: Parameters<typeof getSalesByProduct>[1]) =>
      errorOf(() => getSalesByProduct(fx.owner, input)).then((e) => e.message)
    expect(await invalid({ from: '2026-11-10', to: '2026-11-01' })).toBe(
      'Elige un rango de fechas válido.',
    )
    expect(await invalid({ from: '2026-01-01', to: '2026-11-30' })).toBe(
      'Elige un rango de hasta 92 días.',
    )
    expect(await invalid({ ...wide, customerId: 'nope' })).toBe(
      'El cliente elegido no existe.',
    )
    expect(await invalid({ ...wide, supplierId: 'nope' })).toBe(
      'El proveedor elegido no existe.',
    )
  })

  test('a manager sees only the totals of their warehouse', async () => {
    const fx = await sales()
    const inA = await getSalesByProduct(fx.managerA, wide)
    // Counter sale in A (18000) plus the delivery (20000); B's 6000 stays out.
    expect(inA.filters.warehouse).toBeNull()
    expect(inA.totals).toEqual({
      boxes: 3.17,
      revenueCents: 38_000,
      profitCents: 38_000 - 1900,
    })
    const own = await getSalesByProduct(fx.managerB, {
      ...wide,
      warehouseId: fx.b.id,
    })
    expect(own.filters.warehouse).toBe('Almacén B')
    expect(own.totals.revenueCents).toBe(6000)
    const owner = await getSalesByProduct(fx.owner, wide)
    expect(owner.totals.revenueCents).toBe(44_000)
  })

  test('a manager is refused another warehouse', async () => {
    const fx = await sales()
    expect(
      (
        await errorOf(() =>
          getSalesByProduct(fx.managerA, { ...wide, warehouseId: fx.b.id }),
        )
      ).message,
    ).toBe(forbidden)
  })

  test('someone who manages no warehouse is refused', async () => {
    const fx = await sales()
    const nobody = { ...fx.managerA, assignments: new Map() }
    const customer = { ...fx.managerA, role: 'customer' as const }
    for (const actor of [nobody, customer]) {
      expect(
        (await errorOf(() => getSalesByProduct(actor, wide))).message,
      ).toBe(forbidden)
      expect((await errorOf(() => listReportCustomers(actor))).message).toBe(
        forbidden,
      )
    }
  })

  test('a manager lists the customers too', async () => {
    const fx = await setupReports()
    expect(
      (await listReportCustomers(fx.managerA)).map((item) => item.name),
    ).toEqual(['Distribuidora Norte'])
  })

  test('lists active customers by name for the owner', async () => {
    const fx = await setupReports()
    await createCustomer(fx.owner, {
      warehouseId: fx.a.id,
      name: 'Abarrotes Ana',
    })
    const list = await listReportCustomers(fx.owner)
    expect(list.map((item) => item.name)).toEqual([
      'Abarrotes Ana',
      'Distribuidora Norte',
    ])
  })
})

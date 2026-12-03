import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { clearLosses } from '#/modules/inventory/services/loss-edit'
import { registerProductLoss } from '#/modules/inventory/services/product-loss'
import { listLossMovements } from '#/modules/inventory/services/stock-reads'
import {
  errorOf,
  inventoryState,
  ledgerSum,
  onHandOf,
  receive,
  setupInventory,
} from '#/modules/inventory/services/testing'
import type { Fixture } from '#/modules/inventory/services/testing'

beforeEach(() => resetDatabase(db))

const losses = (fx: Fixture) =>
  listLossMovements(fx.owner, { warehouseId: fx.a.id, withCost: true })

const lose = (fx: Fixture, pieces: number) =>
  registerProductLoss(fx.owner, {
    warehouseId: fx.a.id,
    category: 'dañado',
    note: '',
    lines: [{ productId: fx.milk.id, pieces }],
  })

describe('clearLosses', () => {
  test('hides every merma without touching stock, and later mermas show up', async () => {
    const fx = await setupInventory()
    const lot = await receive(fx, {
      quantity: 10,
      expiresOn: '2026-12-01',
      totalCostCents: 5000,
    })
    await lose(fx, 2)
    await lose(fx, 3)
    const before = await inventoryState()
    expect(await losses(fx)).toHaveLength(2)

    expect(await clearLosses(fx.owner, { warehouseId: fx.a.id })).toEqual({
      cleared: 2,
    })

    expect(await losses(fx)).toHaveLength(0)
    expect(await onHandOf(lot.id)).toBe(5)
    expect(await ledgerSum(lot.id)).toBe(5)
    expect(await inventoryState()).toEqual(before)

    await lose(fx, 1)
    const rows = await losses(fx)
    expect(rows).toHaveLength(1)
    expect(rows[0].quantity).toBe(1)
  })

  test('only the owner may clear', async () => {
    const fx = await setupInventory()
    await receive(fx, { quantity: 10, expiresOn: '2026-12-01' })
    await lose(fx, 2)
    for (const actor of [fx.managerA, fx.staffA]) {
      expect(
        (await errorOf(() => clearLosses(actor, { warehouseId: fx.a.id })))
          .code,
      ).toBe('forbidden')
    }
    expect(await losses(fx)).toHaveLength(1)
  })
})

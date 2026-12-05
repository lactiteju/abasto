import { beforeEach, describe, expect, test } from 'bun:test'
import { asc, eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import { cashMovements } from '#/modules/cash/db/schema'
import { closeCashSession } from '#/modules/cash/services/cash-sessions'
import { lots, stockMovements } from '#/modules/inventory/db/schema'
import { ledgerSum } from '#/modules/inventory/services/testing'
import { createOrder } from '#/modules/orders/services/orders'
import { setPrices } from '#/modules/pricing/services/prices'
import {
  assignRider,
  settleAssignment,
} from '#/modules/riders/services/assignments'
import { editSettlement } from '#/modules/riders/services/settlement-edit'
import {
  errorOf,
  receive,
  riderState,
  setupRiders,
} from '#/modules/riders/services/testing'

beforeEach(() => resetDatabase(db))

/** Two milk lots of 300; 500 pieces to Luis: 30 back, 20 merma, 450 sold, 450.00 handed in. */
async function setup() {
  const fx = await setupRiders()
  const first = await receive(fx, { productId: fx.milkBox.id, quantity: 300 })
  const second = await receive(fx, { productId: fx.milkBox.id, quantity: 300 })
  const lotOf = async (id: string) =>
    (await db.select().from(lots).where(eq(lots.id, id)))[0]
  const detail = await assignRider(fx.staffA, {
    riderId: fx.rider.id,
    lines: [{ productId: fx.milkBox.id, boxes: 41, units: 8 }],
  })
  const lineId = detail.lines[0].id
  await settleAssignment(fx.staffA, {
    assignmentId: detail.id,
    deliveredCents: 450_000,
    lines: [{ lineId, boxes: 2, units: 6, scrap: 20 }],
  })
  const edit = (
    leftover: { boxes: number; units: number },
    scrap: number,
    deliveredCents: number,
    actor = fx.owner,
  ) =>
    editSettlement(actor, {
      assignmentId: detail.id,
      deliveredCents,
      lines: [{ lineId, ...leftover, scrap }],
    })
  const cashNet = async () =>
    (await db.select().from(cashMovements)).reduce(
      (sum, row) => sum + row.amountCents,
      0,
    )
  return { fx, first, second, lotOf, detail, edit, cashNet }
}

describe('editSettlement', () => {
  test('more back and less merma: stock, ledger and cash follow the difference', async () => {
    const { fx, first, second, lotOf, detail, edit, cashNet } = await setup()
    // 50 back, 10 merma, 440 sold: 10 fewer sold, 20 more back, 10 less merma.
    const edited = await edit({ boxes: 4, units: 2 }, 10, 440_000)
    expect(edited).toMatchObject({
      status: 'Liquidada',
      expectedCents: 440_000,
      deliveredCents: 440_000,
      differenceCents: 0,
    })
    expect(edited.lines[0]).toMatchObject({
      leftoverQuantity: 50,
      scrapQuantity: 10,
      soldQuantity: 440,
    })
    expect(await lotOf(first.id)).toMatchObject({ onHand: 0, reserved: 0 })
    expect(await lotOf(second.id)).toMatchObject({ onHand: 150, reserved: 0 })
    expect(await ledgerSum(second.id)).toBe(150)
    const corrections = await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.lotId, second.id))
      .orderBy(asc(stockMovements.createdAt))
    // Original lines stay; the correction is appended.
    expect(corrections.slice(-2).map((m) => [m.type, m.quantity])).toEqual([
      ['sale', 10],
      ['loss', 10],
    ])
    expect(corrections.at(-1)).toMatchObject({
      reference: detail.id,
      actorId: fx.owner.userId,
    })
    // The 450.00 sale stays; the correction withdraws the 10.00 less sold.
    const cash = await db.select().from(cashMovements)
    expect(cash.map((m) => [m.type, m.amountCents]).sort()).toEqual([
      ['sale', 450_000],
      ['withdrawal', -10_000],
    ])
    expect(await cashNet()).toBe(440_000)
  })

  test('selling more raises the sale and takes stock from the lots', async () => {
    const { first, second, lotOf, edit, cashNet } = await setup()
    // Nothing back, no merma: 500 sold, 500.00 handed in.
    const edited = await edit({ boxes: 0, units: 0 }, 0, 500_000)
    expect(edited.expectedCents).toBe(500_000)
    expect(await lotOf(first.id)).toMatchObject({ onHand: 0 })
    expect(await lotOf(second.id)).toMatchObject({ onHand: 100, reserved: 0 })
    expect(await ledgerSum(second.id)).toBe(100)
    expect(await cashNet()).toBe(500_000)
  })

  test('the cash handed in is corrected: only the shortage moves', async () => {
    const { detail, lotOf, second, edit, cashNet } = await setup()
    const before = await db.select().from(stockMovements)
    const edited = await edit({ boxes: 2, units: 6 }, 20, 400_000)
    expect(edited).toMatchObject({
      expectedCents: 450_000,
      deliveredCents: 400_000,
      differenceCents: -50_000,
    })
    expect(await db.select().from(stockMovements)).toHaveLength(before.length)
    expect(await lotOf(second.id)).toMatchObject({ onHand: 130 })
    const diffs = (await db.select().from(cashMovements)).filter(
      (m) => m.type === 'rider_difference',
    )
    expect(diffs.map((m) => m.amountCents)).toEqual([-50_000])
    expect(await cashNet()).toBe(400_000)
    // Back to an exact amount cancels the shortage.
    await edit({ boxes: 2, units: 6 }, 20, 450_000)
    expect(await cashNet()).toBe(450_000)
    expect(detail.id).toBeTruthy()
  })

  test('only the owner may edit; others are refused and nothing changes', async () => {
    const { fx, edit } = await setup()
    const state = await riderState()
    for (const actor of [fx.managerA, fx.staffA, fx.customerActor]) {
      expect(
        (await errorOf(() => edit({ boxes: 0, units: 0 }, 0, 0, actor))).code,
      ).toBe('forbidden')
    }
    expect(await riderState()).toEqual(state)
  })

  test('an assignment still en ruta cannot be edited', async () => {
    const fx = await setupRiders()
    await receive(fx, { productId: fx.milkBox.id, quantity: 100 })
    const detail = await assignRider(fx.staffA, {
      riderId: fx.rider.id,
      lines: [{ productId: fx.milkBox.id, units: 10 }],
    })
    const state = await riderState()
    const error = await errorOf(() =>
      editSettlement(fx.owner, {
        assignmentId: detail.id,
        deliveredCents: 0,
        lines: [{ lineId: detail.lines[0].id, boxes: 0, units: 10 }],
      }),
    )
    expect(error.code).toBe('conflict')
    expect(await riderState()).toEqual(state)
  })

  test('a lot that would go negative refuses the whole edit', async () => {
    const { second, edit } = await setup()
    await db.update(lots).set({ onHand: 0 }).where(eq(lots.id, second.id))
    const state = await riderState()
    expect(
      (await errorOf(() => edit({ boxes: 0, units: 0 }, 0, 500_000))).code,
    ).toBe('conflict')
    expect(await riderState()).toEqual(state)
  })

  test('several products: one goes up, the other down, in one edit', async () => {
    const fx = await setupRiders()
    await setPrices(fx.owner, {
      warehouseId: fx.a.id,
      prices: [{ presentationId: fx.piece(fx.cola).id, priceCents: 2000 }],
    })
    const milk = await receive(fx, { productId: fx.milkBox.id, quantity: 200 })
    const cola = await receive(fx, { productId: fx.cola.id, quantity: 100 })
    const detail = await assignRider(fx.staffA, {
      riderId: fx.rider.id,
      lines: [
        { productId: fx.milkBox.id, boxes: 0, units: 100 },
        { productId: fx.cola.id, boxes: 0, units: 50 },
      ],
    })
    const lineOf = (productId: string) =>
      detail.lines.find((line) => line.productId === productId)!.id
    const lineIds = [lineOf(fx.milkBox.id), lineOf(fx.cola.id)]
    // Milk: 10 back, 90 sold (90.00). Cola: 0 back, 50 sold (100.00).
    await settleAssignment(fx.staffA, {
      assignmentId: detail.id,
      deliveredCents: 190_000,
      lines: [
        { lineId: lineIds[0], boxes: 0, units: 10 },
        { lineId: lineIds[1], boxes: 0, units: 0 },
      ],
    })
    // Milk: all sold (+10 sold). Cola: 20 back (-20 sold).
    const edited = await editSettlement(fx.owner, {
      assignmentId: detail.id,
      deliveredCents: 160_000,
      lines: [
        { lineId: lineIds[0], boxes: 0, units: 0 },
        { lineId: lineIds[1], boxes: 0, units: 20 },
      ],
    })
    expect(edited).toMatchObject({
      expectedCents: 160_000,
      deliveredCents: 160_000,
      differenceCents: 0,
    })
    const onHand = async (id: string) =>
      (await db.select().from(lots).where(eq(lots.id, id)))[0].onHand
    expect(await onHand(milk.id)).toBe(100)
    expect(await onHand(cola.id)).toBe(70)
    expect(await ledgerSum(milk.id)).toBe(100)
    expect(await ledgerSum(cola.id)).toBe(70)
    const net = (await db.select().from(cashMovements)).reduce(
      (sum, row) => sum + row.amountCents,
      0,
    )
    expect(net).toBe(160_000)
  })

  test('two edits in a row keep stock, ledger and cash consistent', async () => {
    const { second, lotOf, edit, cashNet } = await setup()
    await edit({ boxes: 4, units: 2 }, 10, 440_000)
    expect(await lotOf(second.id)).toMatchObject({ onHand: 150 })
    await edit({ boxes: 0, units: 0 }, 0, 500_000)
    expect(await lotOf(second.id)).toMatchObject({ onHand: 100, reserved: 0 })
    expect(await ledgerSum(second.id)).toBe(100)
    expect(await cashNet()).toBe(500_000)
    // Back to the original figures.
    await edit({ boxes: 2, units: 6 }, 20, 450_000)
    expect(await lotOf(second.id)).toMatchObject({ onHand: 130 })
    expect(await ledgerSum(second.id)).toBe(130)
    expect(await cashNet()).toBe(450_000)
  })

  test('units held by an order cannot be taken: the edit is refused', async () => {
    const { fx, second, lotOf, edit } = await setup()
    // 130 on hand in the second lot; an order holds 120 of them.
    await createOrder(fx.staffA, {
      warehouseId: fx.a.id,
      customerId: fx.customer.id,
      lines: [{ presentationId: fx.pieceId, quantity: 120 }],
    })
    expect(await lotOf(second.id)).toMatchObject({ onHand: 130, reserved: 120 })
    const state = await riderState()
    // Selling everything needs 30 more units; only 10 are free.
    expect(
      (await errorOf(() => edit({ boxes: 0, units: 0 }, 0, 500_000))).code,
    ).toBe('conflict')
    expect(await riderState()).toEqual(state)
  })

  test('with the drawer closed a change of money is refused, nothing changes', async () => {
    const { fx, edit } = await setup()
    await closeCashSession(fx.staffA, { warehouseId: fx.a.id, countedCents: 0 })
    const state = await riderState()
    const error = await errorOf(() => edit({ boxes: 4, units: 2 }, 10, 440_000))
    expect(error.code).toBe('conflict')
    expect(error.message).toContain('Abre la caja')
    expect(await riderState()).toEqual(state)
    // Same figures: no money moves, so no drawer is needed.
    await edit({ boxes: 2, units: 6 }, 20, 450_000)
    expect(await riderState()).toEqual(state)
  })

  test('invalid quantities are refused', async () => {
    const { edit } = await setup()
    const state = await riderState()
    expect(
      (await errorOf(() => edit({ boxes: 0, units: 400 }, 101, 0))).code,
    ).toBe('invalid')
    expect(await riderState()).toEqual(state)
  })
})

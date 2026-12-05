import { asc, eq, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import {
  assertCents,
  lockOpenSession,
  postCashMovement,
} from '#/modules/cash/services/cash-ledger'
import { lots } from '#/modules/inventory/db/schema'
import {
  appendMovement,
  fitsInt4,
} from '#/modules/inventory/services/stock-ledger'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { expireOverdueOrders } from '#/modules/orders/services/expiry'
import { byFifo } from '#/modules/orders/services/order-allocation'
import { lockLotsInOrder } from '#/modules/orders/services/reservations'
import {
  riderAllocations,
  riderAssignmentLines,
  riderAssignments,
  riders,
} from '#/modules/riders/db/schema'
import {
  assignmentNotFound,
  readAssignment,
  warehouseOfAssignment,
} from '#/modules/riders/services/assignment-reads'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import {
  readSettleLines,
  splitLine,
} from '#/modules/riders/services/assignments'
import type { SettleLineInput } from '#/modules/riders/services/assignments'

/** Locks the assignment row and checks it is a settled one. */
async function lockSettledAssignment(tx: Tx, assignmentId: string) {
  const assignment = (
    await tx
      .select()
      .from(riderAssignments)
      .where(eq(riderAssignments.id, assignmentId))
      .for('update')
  ).at(0)
  if (!assignment) throw assignmentNotFound()
  if (assignment.status !== 'Liquidada') {
    throw new AppError(
      'conflict',
      'Solo se puede editar un reparto ya liquidado.',
    )
  }
  return assignment
}

/** Marks «no open drawer» while locking it early; only required if money moves. */
const noDrawer = new AppError('conflict', 'No hay una caja abierta.')

type StockChange = {
  lotId: string
  type: 'sale' | 'loss'
  quantity: number
  reason: string
}

/**
 * Owner correction of a settled delivery: what came back, the merma and the
 * cash handed in are re-entered and everything follows from the difference
 * with what was stored. The ledgers are append-only, so nothing is rewritten:
 * stock gets compensating `sale` / `loss` movements per lot (units that stop
 * being sold or scrapped return to the lot, new ones leave it; a lot that
 * would go negative or dip into units held by orders refuses the whole edit),
 * and the drawer gets compensating movements in the CURRENT open session (a
 * `sale` for a higher sold value, a `withdrawal` for a lower one, and a
 * `rider_difference` for the change of the shortage or surplus), so the net
 * cash moved is exactly the change of the cash handed in. The allocations and
 * the assignment's expected / delivered / difference are updated in place:
 * the sales and rider reports read them (still on the original day).
 * All or nothing.
 */
export async function editSettlement(
  actor: Actor,
  input: {
    assignmentId: string
    deliveredCents: number
    lines: ReadonlyArray<SettleLineInput>
  },
): Promise<AssignmentDetail> {
  authorize(actor, 'sales.reopen')
  const warehouseId = await warehouseOfAssignment(db, input.assignmentId)
  assertCents(input.deliveredCents)
  return db.transaction(async (tx) => {
    await expireOverdueOrders(tx, warehouseId)
    const assignment = await lockSettledAssignment(tx, input.assignmentId)
    const lines = await tx
      .select()
      .from(riderAssignmentLines)
      .where(eq(riderAssignmentLines.assignmentId, assignment.id))
      .orderBy(asc(riderAssignmentLines.id))
    const { leftoverOf, scrapOf } = readSettleLines(lines, input.lines)
    // Cash before lots, like every other flow. The drawer is only required
    // later, if the money actually changes.
    const session = await lockOpenSession(
      tx,
      warehouseId,
      () => noDrawer,
    ).catch((error: unknown) => {
      if (error === noDrawer) return null
      throw error
    })
    const allocations = await tx
      .select({
        id: riderAllocations.id,
        lineId: riderAllocations.lineId,
        lotId: riderAllocations.lotId,
        receivedAt: lots.receivedAt,
        quantity: riderAllocations.quantity,
        priceCents: riderAllocations.priceCents,
        priceFactor: riderAllocations.priceFactor,
        pieceCents: riderAllocations.pieceCents,
        soldQuantity: riderAllocations.soldQuantity,
        scrapQuantity: riderAllocations.scrapQuantity,
      })
      .from(riderAllocations)
      .innerJoin(lots, eq(lots.id, riderAllocations.lotId))
      .where(
        inArray(
          riderAllocations.lineId,
          lines.map((line) => line.id),
        ),
      )
    const locked = await lockLotsInOrder(
      tx,
      allocations.map((a) => a.lotId),
    )
    const [rider] = await tx
      .select({ name: riders.name })
      .from(riders)
      .where(eq(riders.id, assignment.riderId))
    const changes: Array<StockChange> = []
    let expectedCents = 0
    for (const line of lines) {
      const own = allocations
        .filter((a) => a.lineId === line.id)
        .sort((a, b) =>
          byFifo(
            { receivedAt: a.receivedAt, id: a.lotId },
            { receivedAt: b.receivedAt, id: b.lotId },
          ),
        )
      const split = splitLine(
        own,
        line.assignedQuantity,
        leftoverOf.get(line.id)!,
        scrapOf.get(line.id)!,
      )
      for (const { allocation, sold, cents, scrap, leftover } of split) {
        expectedCents += cents
        const soldMore = sold - (allocation.soldQuantity ?? 0)
        const scrapMore = scrap - (allocation.scrapQuantity ?? 0)
        if (soldMore) {
          changes.push({
            lotId: allocation.lotId,
            type: 'sale',
            quantity: -soldMore,
            reason: 'Reparto liquidado: corrección',
          })
        }
        if (scrapMore) {
          changes.push({
            lotId: allocation.lotId,
            type: 'loss',
            quantity: -scrapMore,
            reason: `dañado: Reparto ${rider.name} (corrección)`,
          })
        }
        await tx
          .update(riderAllocations)
          .set({
            soldQuantity: sold,
            leftoverQuantity: leftover,
            scrapQuantity: scrap,
          })
          .where(eq(riderAllocations.id, allocation.id))
      }
      await tx
        .update(riderAssignmentLines)
        .set({ leftoverQuantity: leftoverOf.get(line.id)! })
        .where(eq(riderAssignmentLines.id, line.id))
    }
    if (!fitsInt4(expectedCents)) {
      throw new AppError('invalid', 'El total del reparto es demasiado grande.')
    }
    // Units coming back first, so a lot never dips below zero halfway.
    changes.sort((a, b) => b.quantity - a.quantity)
    for (const change of changes) {
      await appendMovement(tx, locked.get(change.lotId)!, {
        type: change.type,
        quantity: change.quantity,
        reason: change.reason,
        reference: assignment.id,
        actorId: actor.userId,
      })
    }
    const difference = input.deliveredCents - expectedCents
    const saleChange = expectedCents - (assignment.expectedCents ?? 0)
    const differenceChange = difference - (assignment.differenceCents ?? 0)
    if (saleChange || differenceChange) {
      if (!session) {
        throw new AppError(
          'conflict',
          'Abre la caja para corregir la liquidación: el ajuste se registra hoy.',
        )
      }
      const reason = `Corrección de reparto · ${rider.name}`
      if (saleChange) {
        await postCashMovement(tx, session, {
          type: saleChange > 0 ? 'sale' : 'withdrawal',
          amountCents: saleChange,
          reason,
          actorId: actor.userId,
        })
      }
      if (differenceChange) {
        await postCashMovement(tx, session, {
          type: 'rider_difference',
          amountCents: differenceChange,
          reason: `${reason} (${difference < 0 ? 'Faltante' : difference > 0 ? 'Sobrante' : 'Sin diferencia'})`,
          actorId: actor.userId,
        })
      }
    }
    await tx
      .update(riderAssignments)
      .set({
        expectedCents,
        deliveredCents: input.deliveredCents,
        differenceCents: difference,
      })
      .where(eq(riderAssignments.id, assignment.id))
    return readAssignment(tx, assignment.id)
  })
}

import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations, products } from '#/modules/catalog/db/schema'
import {
  assertCents,
  lockOpenSession,
  postCashMovement,
} from '#/modules/cash/services/cash-ledger'
import { lots } from '#/modules/inventory/db/schema'
import {
  appendMovement,
  fitsInt4,
  requireWarehouse,
} from '#/modules/inventory/services/stock-ledger'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { now } from '#/modules/orders/services/clock'
import { expireOverdueOrders } from '#/modules/orders/services/expiry'
import {
  byFifo,
  fifoPlanner,
  readSellableLots,
  reserveAllocations,
} from '#/modules/orders/services/order-allocation'
import {
  lockLotsInOrder,
  releaseLots,
} from '#/modules/orders/services/reservations'
import { readRoutePrices } from '#/modules/pricing/services/price-reads'
import {
  riderAllocations,
  riderAssignmentLines,
  riderAssignments,
  riders,
} from '#/modules/riders/db/schema'
import { priceSold } from '#/modules/riders/lib/allocation-pricing'
import type { PricedAllocation } from '#/modules/riders/lib/allocation-pricing'
import { isUuid, toBaseUnits } from '#/modules/riders/lib/quantities'
import type { BoxesAndUnits } from '#/modules/riders/lib/quantities'
import {
  assignmentNotFound,
  readAssignment,
  warehouseOfAssignment,
} from '#/modules/riders/services/assignment-reads'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import { routes } from '#/modules/routes/db/schema'
import { riderNotFound } from '#/modules/riders/services/riders'

export type AssignLineInput = BoxesAndUnits & { productId: string }
/** `scrap` is the merma in pieces (damaged: neither sold nor returned); default 0. */
export type SettleLineInput = BoxesAndUnits & {
  lineId: string
  scrap?: number
}

const notEnRoute = () =>
  new AppError('conflict', 'Este reparto ya no está en ruta.')

/**
 * Locks the assignment row and checks it is still "En ruta". The status guard
 * under the lock is what makes settle and cancel run at most once, together.
 */
export async function lockOpenAssignment(tx: Tx, assignmentId: string) {
  const assignment = (
    await tx
      .select()
      .from(riderAssignments)
      .where(eq(riderAssignments.id, assignmentId))
      .for('update')
  ).at(0)
  if (!assignment) throw assignmentNotFound()
  if (assignment.status !== 'En ruta') throw notEnRoute()
  return assignment
}

export function validateAssignLines(lines: ReadonlyArray<AssignLineInput>) {
  if (!lines.length) {
    throw new AppError('invalid', 'Agrega al menos un producto al reparto.')
  }
  if (new Set(lines.map((line) => line.productId)).size !== lines.length) {
    throw new AppError('invalid', 'No repitas el mismo producto en el reparto.')
  }
  if (lines.some((line) => !isUuid(line.productId))) {
    throw new AppError('not_found', 'No encontramos ese producto.')
  }
}

export type ProductInfo = {
  name: string
  boxFactor: number
  defaultPresentationId: string | null
  defaultFactor: number
  pieceId: string | null
  /** Pago a ruta por caja of the product now; frozen on the line when created. */
  routePayCents: number
}

/** Name, box (largest active presentation) and default presentation of each product. */
export async function readProducts(tx: Tx, productIds: Array<string>) {
  const rows = await tx
    .select({
      productId: products.id,
      name: products.name,
      routePayCents: products.routePayCents,
      presentationId: presentations.id,
      factor: presentations.factor,
      isDefault: presentations.isDefault,
      active: presentations.active,
    })
    .from(products)
    .leftJoin(presentations, eq(presentations.productId, products.id))
    .where(inArray(products.id, productIds))
  const info = new Map<string, ProductInfo>()
  for (const row of rows) {
    const current = info.get(row.productId) ?? {
      name: row.name,
      boxFactor: 1,
      defaultPresentationId: null,
      defaultFactor: 1,
      pieceId: null,
      routePayCents: row.routePayCents,
    }
    if (row.presentationId && row.active) {
      current.boxFactor = Math.max(current.boxFactor, row.factor ?? 1)
    }
    if (row.presentationId && row.active && row.factor === 1) {
      current.pieceId = row.presentationId
    }
    if (row.presentationId && row.isDefault) {
      current.defaultPresentationId = row.presentationId
      current.defaultFactor = row.factor ?? 1
    }
    info.set(row.productId, current)
  }
  return info
}

export type Pricing = {
  standard: Map<string, number | null>
  /** Only a price set for the piece itself counts. */
  ownPiece: Map<string, number | null>
}

/** Effective rider-route prices by presentation; without an own piece price the piece is the prorated box price. */
export async function readPricing(
  tx: Tx,
  warehouseId: string,
): Promise<Pricing> {
  const prices = await readRoutePrices(tx, warehouseId)
  return {
    standard: new Map(
      prices.map((row) => [row.presentationId, row.priceCents]),
    ),
    ownPiece: new Map(
      prices
        .filter((row) => row.origin === 'own')
        .map((row) => [row.presentationId, row.priceCents]),
    ),
  }
}

/** Allocation rows of one line with the sale prices frozen now. */
export function allocationRows(
  lineId: string,
  product: ProductInfo,
  allocation: ReadonlyArray<{ lotId: string; quantity: number }>,
  { standard, ownPiece }: Pricing,
) {
  return allocation.map(({ lotId, quantity }) => {
    const priceCents = product.defaultPresentationId
      ? standard.get(product.defaultPresentationId)
      : null
    if (priceCents == null) {
      throw new AppError(
        'conflict',
        `${product.name} no tiene precio en este almacén.`,
      )
    }
    // A product sold by the piece by default has one price already.
    const pieceCents =
      product.defaultFactor > 1 && product.pieceId
        ? (ownPiece.get(product.pieceId) ?? null)
        : null
    return {
      lineId,
      lotId,
      quantity,
      priceCents,
      priceFactor: product.defaultFactor,
      pieceCents,
    }
  })
}

/** The route of a load must exist, be active and belong to its warehouse. */
async function checkAssignmentRoute(
  tx: Tx,
  warehouseId: string,
  routeId: string | null | undefined,
): Promise<string | null> {
  if (routeId == null) return null
  const invalid = () =>
    new AppError('invalid', 'Elige un recorrido activo de este almacén.')
  if (!isUuid(routeId)) throw invalid()
  const route = (
    await tx.select().from(routes).where(eq(routes.id, routeId))
  ).at(0)
  if (!route || route.warehouseId !== warehouseId || !route.active) {
    throw invalid()
  }
  return route.id
}

/**
 * Hands stock to a rider: converts boxes + units to base units, reserves the
 * product's lots FIFO (the order rules: expired lots excluded, no overselling,
 * same locks) and freezes the sale price of every allocation. Nothing is sold
 * and no cash moves until settlement.
 */
export async function assignRider(
  actor: Actor,
  input: {
    riderId: string
    /** Optional route of the same warehouse (active) the rider follows. */
    routeId?: string | null
    lines: ReadonlyArray<AssignLineInput>
  },
): Promise<AssignmentDetail> {
  if (!isUuid(input.riderId)) throw riderNotFound()
  const head = (
    await db
      .select({ warehouseId: riders.warehouseId })
      .from(riders)
      .where(eq(riders.id, input.riderId))
  ).at(0)
  if (!head) throw riderNotFound()
  authorize(actor, 'warehouse.operate', head.warehouseId)
  validateAssignLines(input.lines)
  return db.transaction((tx) =>
    assignRiderInTx(tx, actor, input, head.warehouseId),
  )
}

/** The body of `assignRider` inside the caller's transaction (inputs already validated). */
export async function assignRiderInTx(
  tx: Tx,
  actor: Actor,
  input: {
    riderId: string
    routeId?: string | null
    lines: ReadonlyArray<AssignLineInput>
  },
  warehouseId: string,
): Promise<AssignmentDetail> {
  await requireWarehouse(tx, warehouseId)
  await expireOverdueOrders(tx, warehouseId)
  const rider = (
    await tx
      .select()
      .from(riders)
      .where(eq(riders.id, input.riderId))
      .for('update')
  ).at(0)
  if (!rider) throw riderNotFound()
  if (!rider.active) {
    throw new AppError('conflict', 'Este repartidor está inactivo.')
  }
  const open = await tx
    .select({ id: riderAssignments.id })
    .from(riderAssignments)
    .where(
      and(
        eq(riderAssignments.riderId, rider.id),
        eq(riderAssignments.status, 'En ruta'),
      ),
    )
  if (open.length) {
    throw new AppError(
      'conflict',
      'Este repartidor ya tiene un reparto en ruta.',
    )
  }
  const routeId = await checkAssignmentRoute(tx, warehouseId, input.routeId)
  const productIds = input.lines.map((line) => line.productId)
  const info = await readProducts(tx, productIds)
  const wanted = input.lines.map((line) => {
    const product = info.get(line.productId)
    if (!product)
      throw new AppError('not_found', 'No encontramos ese producto.')
    const baseQuantity = toBaseUnits(line, product.boxFactor)
    if (baseQuantity < 1) {
      throw new AppError(
        'invalid',
        `Indica cuántas cajas o unidades de ${product.name}.`,
      )
    }
    return { productId: line.productId, product, baseQuantity }
  })
  const sellable = await readSellableLots(tx, warehouseId, productIds, {
    lock: true,
  })
  const pricing = await readPricing(tx, warehouseId)
  const plan = fifoPlanner(sellable)
  const plans = wanted.map((line) => ({
    productName: line.product.name,
    ...plan(line.productId, line.baseQuantity),
  }))
  const allocations = await reserveAllocations(tx, plans)
  const [assignment] = await tx
    .insert(riderAssignments)
    .values({
      warehouseId,
      riderId: rider.id,
      routeId,
      status: 'En ruta',
      createdBy: actor.userId,
      createdAt: now(),
    })
    .returning({ id: riderAssignments.id })
  for (const [index, line] of wanted.entries()) {
    const [stored] = await tx
      .insert(riderAssignmentLines)
      .values({
        assignmentId: assignment.id,
        productId: line.productId,
        boxFactor: line.product.boxFactor,
        assignedQuantity: line.baseQuantity,
        routePayCents: line.product.routePayCents,
      })
      .returning({ id: riderAssignmentLines.id })
    await tx
      .insert(riderAllocations)
      .values(
        allocationRows(stored.id, line.product, allocations[index], pricing),
      )
  }
  return readAssignment(tx, assignment.id)
}

/** Cancels an "En ruta" assignment and gives every reserved unit back. */
export async function cancelAssignment(
  actor: Actor,
  input: { assignmentId: string },
): Promise<AssignmentDetail> {
  const warehouseId = await warehouseOfAssignment(db, input.assignmentId)
  authorize(actor, 'warehouse.operate', warehouseId)
  return db.transaction(async (tx) => {
    await expireOverdueOrders(tx, warehouseId)
    await lockOpenAssignment(tx, input.assignmentId)
    const held = await tx
      .select({
        lotId: riderAllocations.lotId,
        quantity: riderAllocations.quantity,
      })
      .from(riderAllocations)
      .innerJoin(
        riderAssignmentLines,
        eq(riderAssignmentLines.id, riderAllocations.lineId),
      )
      .where(eq(riderAssignmentLines.assignmentId, input.assignmentId))
    const perLot = new Map<string, number>()
    for (const { lotId, quantity } of held) {
      perLot.set(lotId, (perLot.get(lotId) ?? 0) + quantity)
    }
    await releaseLots(tx, perLot)
    await tx
      .update(riderAssignments)
      .set({ status: 'Cancelada', closedBy: actor.userId, closedAt: now() })
      .where(eq(riderAssignments.id, input.assignmentId))
    return readAssignment(tx, input.assignmentId)
  })
}

type AssignmentLine = typeof riderAssignmentLines.$inferSelect

/** Validates what came back and the merma of every line; base units per line id. */
export function readSettleLines(
  lines: ReadonlyArray<AssignmentLine>,
  entries: ReadonlyArray<SettleLineInput>,
) {
  const leftoverOf = new Map<string, number>()
  const scrapOf = new Map<string, number>()
  for (const entry of entries) {
    const line = lines.find((candidate) => candidate.id === entry.lineId)
    if (!line || leftoverOf.has(line.id)) {
      throw new AppError(
        'invalid',
        'Revisa las líneas del reparto: cada producto va una sola vez.',
      )
    }
    const leftover = toBaseUnits(entry, line.boxFactor)
    if (leftover > line.assignedQuantity) {
      throw new AppError(
        'invalid',
        'Lo que regresó no puede ser más de lo que se asignó.',
      )
    }
    const scrap = entry.scrap ?? 0
    if (!Number.isSafeInteger(scrap) || scrap < 0) {
      throw new AppError(
        'invalid',
        'La merma debe ser un número entero de piezas, cero o más.',
      )
    }
    if (leftover + scrap > line.assignedQuantity) {
      throw new AppError(
        'invalid',
        'Lo que regresó más la merma no puede ser más de lo que se asignó.',
      )
    }
    leftoverOf.set(line.id, leftover)
    scrapOf.set(line.id, scrap)
  }
  if (leftoverOf.size !== lines.length) {
    throw new AppError(
      'invalid',
      'Indica lo que regresó de cada producto del reparto.',
    )
  }
  return { leftoverOf, scrapOf }
}

type LineAllocation = PricedAllocation & { id: string; lotId: string }

/**
 * Splits one line's totals over its allocations (oldest first): sold from the
 * oldest, merma from the newest not-sold units, the rest is leftover. Shared
 * by the settlement and its later correction.
 */
export function splitLine<T extends LineAllocation>(
  own: ReadonlyArray<T>,
  assigned: number,
  leftover: number,
  lineScrap: number,
) {
  const priced = priceSold(own, assigned - leftover - lineScrap)
  const scrapped = new Map<string, number>()
  let scrapLeft = lineScrap
  for (const position of own.keys()) {
    const index = own.length - 1 - position
    const take = Math.min(own[index].quantity - priced[index].sold, scrapLeft)
    scrapped.set(own[index].id, take)
    scrapLeft -= take
  }
  return own.map((allocation, position) => {
    const { sold, cents } = priced[position]
    const scrap = scrapped.get(allocation.id)!
    return {
      allocation,
      sold,
      cents,
      scrap,
      leftover: allocation.quantity - sold - scrap,
    }
  })
}

/**
 * Closes the day: the leftover goes back to available stock in the same lots,
 * the merma (damaged pieces, newest allocations first) is written off as `loss`
 * movements on its lots and never returns to stock or counts as sold,
 * the sold remainder (assigned − leftover, taken from the oldest allocations
 * first) is a `sale` movement per allocation, and its value at the frozen
 * prices is one cash `sale` in the warehouse's open drawer. The difference
 * with the cash the rider handed in is stored and, when not zero, posted as
 * its own `rider_difference` movement naming the rider. All or nothing, and
 * only once.
 */
export async function settleAssignment(
  actor: Actor,
  input: {
    assignmentId: string
    deliveredCents: number
    lines: ReadonlyArray<SettleLineInput>
  },
): Promise<AssignmentDetail> {
  const warehouseId = await warehouseOfAssignment(db, input.assignmentId)
  authorize(actor, 'warehouse.operate', warehouseId)
  assertCents(input.deliveredCents)
  return db.transaction(async (tx) => {
    await expireOverdueOrders(tx, warehouseId)
    const assignment = await lockOpenAssignment(tx, input.assignmentId)
    const lines = await tx
      .select()
      .from(riderAssignmentLines)
      .where(eq(riderAssignmentLines.assignmentId, assignment.id))
      .orderBy(asc(riderAssignmentLines.id))
    const { leftoverOf, scrapOf } = readSettleLines(lines, input.lines)
    const session = await lockOpenSession(tx, warehouseId)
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
    const released = new Map<string, number>()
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
      const lineScrap = scrapOf.get(line.id)!
      // Whole boxes at the box price, loose pieces at the piece price. Merma
      // comes out of what was not sold, newest allocation first.
      const split = splitLine(
        own,
        line.assignedQuantity,
        leftoverOf.get(line.id)!,
        lineScrap,
      )
      for (const { allocation, sold, cents, scrap, leftover } of split) {
        if (sold > 0) {
          await appendMovement(
            tx,
            locked.get(allocation.lotId)!,
            {
              type: 'sale',
              quantity: -sold,
              reason: 'Reparto liquidado',
              reference: assignment.id,
              actorId: actor.userId,
            },
            { fromReserved: true },
          )
          expectedCents += cents
        }
        if (scrap > 0) {
          // Held by the rider (reserved), now written off: the lot loses the
          // units and the reservation together, and is not replenished.
          await appendMovement(
            tx,
            locked.get(allocation.lotId)!,
            {
              type: 'loss',
              quantity: -scrap,
              reason: `dañado: Reparto ${rider.name}`,
              reference: assignment.id,
              actorId: actor.userId,
            },
            { fromReserved: true },
          )
        }
        if (leftover > 0) {
          released.set(
            allocation.lotId,
            (released.get(allocation.lotId) ?? 0) + leftover,
          )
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
    await releaseLots(tx, released)
    if (!fitsInt4(expectedCents)) {
      throw new AppError('invalid', 'El total del reparto es demasiado grande.')
    }
    // The drawer records the sale at the sold value (what Reports show); a
    // shortage or surplus against the cash handed in is its own movement, so
    // the net cash in is exactly what the rider handed in.
    const difference = input.deliveredCents - expectedCents
    const sale =
      expectedCents > 0
        ? await postCashMovement(tx, session, {
            type: 'sale',
            amountCents: expectedCents,
            reason: 'Reparto liquidado',
            actorId: actor.userId,
          })
        : null
    const differenceMovement =
      difference === 0
        ? null
        : await postCashMovement(tx, session, {
            type: 'rider_difference',
            amountCents: difference,
            reason: `${difference < 0 ? 'Faltante' : 'Sobrante'} de reparto · ${rider.name}`,
            actorId: actor.userId,
          })
    await tx
      .update(riderAssignments)
      .set({
        status: 'Liquidada',
        closedBy: actor.userId,
        closedAt: now(),
        expectedCents,
        deliveredCents: input.deliveredCents,
        differenceCents: difference,
        cashMovementId: sale?.id ?? null,
        differenceMovementId: differenceMovement?.id ?? null,
      })
      .where(eq(riderAssignments.id, assignment.id))
    return readAssignment(tx, assignment.id)
  })
}

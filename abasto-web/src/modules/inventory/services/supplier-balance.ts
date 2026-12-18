import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { products, suppliers } from '#/modules/catalog/db/schema'
import {
  pendingKindOf,
  purchaseLines,
  purchases,
  supplierPendings,
} from '#/modules/inventory/db/schema'
import type {
  OriginType,
  PendingKind,
  ReturnResolution,
} from '#/modules/inventory/db/schema'
import { orderCode } from '#/modules/inventory/lib/order-code'
import { openOf, valueUpTo } from '#/modules/inventory/lib/pending-value'
import type { BalanceNumbers } from '#/modules/inventory/lib/pending-value'
import type { Tx } from '#/modules/inventory/services/stock-ledger'

/**
 * Supplier balances belong to the warehouse of the order that caused them
 * (`purchaseId` → `purchases.warehouseId`): every origin entry is written by a
 * receiving order (replacements and credits copy the origin's order), and
 * `purchase_id` is only null on settlements such as write-offs. So the same
 * supplier can owe boxes to one warehouse and be owed none by another, and
 * only managers of that warehouse (or the owner) read and settle them.
 * An origin without an order would belong to no warehouse: it never shows in
 * a warehouse list and only the owner may settle it.
 * Without `warehouseId`, any manager of any warehouse passes (callers that
 * then filter by warehouse must pass it).
 */
export function authorizeSupplierBalance(actor: Actor, warehouseId?: string) {
  if (warehouseId) return authorize(actor, 'warehouse.manage', warehouseId)
  const allowed =
    actor.role === 'owner' ||
    [...actor.assignments.values()].includes('manager')
  if (!allowed) {
    throw new AppError('forbidden', 'No tienes permiso para esta acción.')
  }
}

/** Authorizes settling a loaded balance: managers of its warehouse; owner only when it has none. */
export function authorizeBalance(actor: Actor, balance: Balance) {
  if (balance.warehouseId) {
    return authorize(actor, 'warehouse.manage', balance.warehouseId)
  }
  authorize(actor, 'warehouses.manage')
}

/** Locks the supplier row so concurrent settlements cannot exceed what is owed. */
export async function lockSupplier(tx: Tx, supplierId: string) {
  const found = (
    await tx
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(eq(suppliers.id, supplierId))
      .for('update')
  ).at(0)
  if (!found) throw new AppError('not_found', 'No encontramos ese proveedor.')
}

export const balanceNotFound = () =>
  new AppError('not_found', 'No encontramos ese saldo.')

/** An origin ledger entry (Por reponer, Por devolver or Descuento a favor) with what has been settled of it. */
export type Balance = {
  id: string
  kind: PendingKind
  supplierId: string
  supplierName: string
  productId: string
  productName: string
  sku: string
  purchaseId: string | null
  /** Warehouse of the order that caused it; null only for an origin without an order. */
  warehouseId: string | null
  /** Lot code of the order that caused it: its reference or `PED-` + folio. */
  originCode: string
  /** Pieces per box of the order line that owes it. */
  boxFactor: number
  quantity: number
  valueCents: number
  /** Net of reopenings; positive. */
  settledUnits: number
  settledValueCents: number
  createdAt: Date
}

/**
 * Origin entries with their settled totals, oldest first. Boxes count with the
 * factor of the order line that owes them, not the product's current default.
 */
export async function loadBalances(
  tx: Tx | typeof db,
  where: { ids?: Array<string>; supplierId?: string; warehouseId?: string },
): Promise<Array<Balance>> {
  if (where.ids && !where.ids.length) return []
  const rows = await tx
    .select({
      id: supplierPendings.id,
      type: supplierPendings.type,
      supplierId: supplierPendings.supplierId,
      supplierName: suppliers.name,
      productId: supplierPendings.productId,
      productName: products.name,
      sku: products.sku,
      purchaseId: supplierPendings.purchaseId,
      warehouseId: purchases.warehouseId,
      reference: sql<string>`coalesce(${purchases.reference}, '')`,
      folio: sql<number>`coalesce(${purchases.folio}, 0)::int`,
      boxFactor: sql<number>`coalesce(${purchaseLines.boxFactor}, 1)::int`,
      quantity: supplierPendings.quantity,
      valueCents: supplierPendings.valueCents,
      settledUnits: sql<number>`coalesce((select -sum(settlement.quantity) from supplier_pendings as settlement where settlement.settles_id = ${supplierPendings.id}), 0)::int`,
      settledValueCents: sql<number>`coalesce((select -sum(settlement.value_cents) from supplier_pendings as settlement where settlement.settles_id = ${supplierPendings.id}), 0)::int`,
      createdAt: supplierPendings.createdAt,
    })
    .from(supplierPendings)
    .innerJoin(suppliers, eq(suppliers.id, supplierPendings.supplierId))
    .innerJoin(products, eq(products.id, supplierPendings.productId))
    .leftJoin(purchases, eq(purchases.id, supplierPendings.purchaseId))
    .leftJoin(
      purchaseLines,
      and(
        eq(purchaseLines.purchaseId, supplierPendings.purchaseId),
        eq(purchaseLines.productId, supplierPendings.productId),
      ),
    )
    .where(
      and(
        isNull(supplierPendings.settlesId),
        where.ids ? inArray(supplierPendings.id, where.ids) : undefined,
        where.supplierId
          ? eq(supplierPendings.supplierId, where.supplierId)
          : undefined,
        where.warehouseId
          ? eq(purchases.warehouseId, where.warehouseId)
          : undefined,
      ),
    )
    .orderBy(asc(supplierPendings.createdAt), asc(supplierPendings.id))
  return rows.map(({ type, reference, folio, ...row }) => ({
    ...row,
    kind: pendingKindOf(type as OriginType),
    originCode: row.purchaseId ? orderCode({ reference, folio }) : '',
  }))
}

export const boxesOpen = (balance: Balance) => openOf(balance).boxes

/**
 * Loads balances by id for a supplier whose lock the caller holds. Refuses ids
 * that do not exist, belong to another supplier or (with `warehouseId`) to
 * another warehouse; keeps the order of `ids`.
 */
export async function loadSupplierBalances(
  tx: Tx,
  supplierId: string,
  ids: Array<string>,
  warehouseId?: string,
) {
  const found = await loadBalances(tx, { ids })
  const byId = new Map(found.map((balance) => [balance.id, balance]))
  return ids.map((id) => {
    const balance = byId.get(id)
    if (!balance) throw balanceNotFound()
    if (balance.supplierId !== supplierId) {
      throw new AppError('invalid', 'Ese saldo no pertenece a este proveedor.')
    }
    if (warehouseId && balance.warehouseId !== warehouseId) {
      throw new AppError('invalid', 'Ese saldo pertenece a otro almacén.')
    }
    return balance
  })
}

/**
 * Units and value that settling `units` pieces closes. Null when more than
 * open is asked; closing everything takes the exact remaining value.
 */
export function settleUnits(entry: BalanceNumbers, units: number) {
  const open = openOf(entry)
  if (units > open.units) return null
  const remaining = entry.valueCents - entry.settledValueCents
  const share =
    valueUpTo(entry.quantity, entry.valueCents, entry.settledUnits + units) -
    valueUpTo(entry.quantity, entry.valueCents, entry.settledUnits)
  return {
    units,
    valueCents: units === open.units ? remaining : Math.min(share, remaining),
  }
}

type SettleInput = {
  balance: Balance
  boxes: number
  /** Loose pieces on top of the boxes (default 0). */
  pieces?: number
  type: 'replaced' | 'returned' | 'scrapped'
  /** Receiving order for a replacement; null otherwise. */
  purchaseId: string | null
  actorId: string
  resolution?: ReturnResolution
  creditCents?: number | null
}

/**
 * Settles `boxes` boxes (plus loose `pieces`) of an origin entry by appending a negative entry that
 * names it. Returns the settled value in cents (positive) and units. Callers
 * hold the supplier lock; refuses with `tooMany` when more than open is asked.
 */
export async function settleBalance(
  tx: Tx,
  input: SettleInput,
  tooMany: () => AppError,
) {
  const settled = settleUnits(
    input.balance,
    input.boxes * input.balance.boxFactor + (input.pieces ?? 0),
  )
  if (!settled) throw tooMany()
  await tx.insert(supplierPendings).values({
    supplierId: input.balance.supplierId,
    productId: input.balance.productId,
    purchaseId: input.purchaseId,
    settlesId: input.balance.id,
    type: input.type,
    quantity: -settled.units,
    valueCents: -settled.valueCents,
    resolution: input.resolution ?? null,
    creditCents: input.creditCents ?? null,
    actorId: input.actorId,
  })
  return settled
}

/**
 * Closes whatever is still open of a "Por reponer" or "Descuento a favor"
 * balance on a new order. Returns the value in cents (positive).
 */
export async function discountBalance(
  tx: Tx,
  balance: Balance,
  purchaseId: string,
  actorId: string,
) {
  const { units } = openOf(balance)
  const valueCents = balance.valueCents - balance.settledValueCents
  await tx.insert(supplierPendings).values({
    supplierId: balance.supplierId,
    productId: balance.productId,
    purchaseId,
    settlesId: balance.id,
    type: 'discounted',
    quantity: -units,
    valueCents: -valueCents,
    actorId,
  })
  return valueCents
}

type PendingEntry = typeof supplierPendings.$inferSelect

/**
 * Discounts of an order still in force: `discounted` entries without a
 * `reopened` mirror yet, oldest first. A balance counts once per discount, so
 * reopening twice (an edit, then a cancel) can never mirror an entry twice.
 */
export async function activeDiscounts(
  tx: Tx,
  purchaseId: string,
): Promise<Array<PendingEntry>> {
  const entries = await tx
    .select()
    .from(supplierPendings)
    .where(
      and(
        eq(supplierPendings.purchaseId, purchaseId),
        inArray(supplierPendings.type, ['discounted', 'reopened']),
      ),
    )
    .orderBy(asc(supplierPendings.createdAt), asc(supplierPendings.id))
  const reopened = new Map<string, number>()
  for (const entry of entries) {
    if (entry.type === 'reopened' && entry.settlesId) {
      reopened.set(entry.settlesId, (reopened.get(entry.settlesId) ?? 0) + 1)
    }
  }
  return entries.filter((entry) => {
    if (entry.type !== 'discounted' || !entry.settlesId) return false
    const left = reopened.get(entry.settlesId) ?? 0
    if (left > 0) {
      reopened.set(entry.settlesId, left - 1)
      return false
    }
    return true
  })
}

/** Appends the mirror entries that give the discounted balances back. */
export async function reopenEntries(
  tx: Tx,
  purchaseId: string,
  entries: Array<PendingEntry>,
  actorId: string,
) {
  if (!entries.length) return
  await tx.insert(supplierPendings).values(
    entries.map((entry) => ({
      supplierId: entry.supplierId,
      productId: entry.productId,
      purchaseId,
      settlesId: entry.settlesId,
      type: 'reopened' as const,
      quantity: -entry.quantity,
      valueCents: -entry.valueCents,
      actorId,
    })),
  )
}

/** Reopens, with mirror entries, the balances a cancelled order still had discounted. */
export async function reopenDiscounts(
  tx: Tx,
  purchaseId: string,
  actorId: string,
) {
  await reopenEntries(
    tx,
    purchaseId,
    await activeDiscounts(tx, purchaseId),
    actorId,
  )
}

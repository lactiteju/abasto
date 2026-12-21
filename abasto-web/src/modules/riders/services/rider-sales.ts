/**
 * Sales a rider declares on the way (model A). A sale is linked to the rider's
 * open assignment, takes its lines from the load (quantity ≤ what is left on
 * the truck) and freezes the unit price (customer rules over the route list
 * price) when it is made. It never posts cash or moves stock: the settlement
 * stays the single place where both happen and only uses the sales to prefill.
 */
import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { presentations, products } from '#/modules/catalog/db/schema'
import {
  customerCommercialRules,
  customers,
} from '#/modules/customers/db/schema'
import { resolveCustomerPrice } from '#/modules/customers/services/commercial-rules'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { businessDate, now } from '#/modules/orders/services/clock'
import { readRoutePrices } from '#/modules/pricing/services/price-reads'
import {
  riderAssignmentLines,
  riderAssignments,
  riderSaleLines,
  riderSales,
} from '#/modules/riders/db/schema'
import { effectiveMarkedAt } from '#/modules/deliveries/lib/stop-marks'
import { isUuid } from '#/modules/riders/lib/quantities'
import { mergeLines, remainingBase } from '#/modules/riders/lib/rider-sales'
import type { SignedRider } from '#/modules/riders/services/rider-access'

type Executor = Pick<typeof db, 'select'>

export type SaleLineView = {
  productId: string
  productName: string
  presentationId: string
  presentationName: string
  quantity: number
  baseQuantity: number
  listPriceCents: number
  unitPriceCents: number
  lineCents: number
}
export type SaleView = {
  id: string
  saleId: string
  assignmentId: string
  customerId: string | null
  customerName: string
  soldAt: Date
  totalCents: number
  cashReceivedCents: number
  changeCents: number
  lines: Array<SaleLineView>
}

export const publicCustomerName = 'Público general'
const noLoad = () =>
  new AppError('conflict', 'No tienes un reparto en ruta para vender.')

async function openAssignmentId(executor: Executor, riderId: string) {
  return (
    await executor
      .select({ id: riderAssignments.id })
      .from(riderAssignments)
      .where(
        and(
          eq(riderAssignments.riderId, riderId),
          eq(riderAssignments.status, 'En ruta'),
        ),
      )
  ).at(0)?.id
}

/** Base units already declared sold per product (all sales of the assignment). */
async function soldBaseByProduct(executor: Executor, assignmentId: string) {
  const rows = await executor
    .select({
      productId: riderSaleLines.productId,
      base: sql<number>`coalesce(sum(${riderSaleLines.baseQuantity}), 0)::int`,
    })
    .from(riderSaleLines)
    .innerJoin(riderSales, eq(riderSales.id, riderSaleLines.saleId))
    .where(eq(riderSales.assignmentId, assignmentId))
    .groupBy(riderSaleLines.productId)
  return new Map(rows.map((row) => [row.productId, row.base]))
}

/** The rider's load with what is left of each product and its sellable presentations. */
export async function getRiderLoad(rider: SignedRider) {
  const assignmentId = await openAssignmentId(db, rider.riderId)
  if (!assignmentId) return { assignmentId: null, items: [] }
  const lines = await db
    .select({
      productId: riderAssignmentLines.productId,
      assigned: riderAssignmentLines.assignedQuantity,
      name: products.name,
      imageUrl: products.imageUrl,
    })
    .from(riderAssignmentLines)
    .innerJoin(products, eq(products.id, riderAssignmentLines.productId))
    .where(eq(riderAssignmentLines.assignmentId, assignmentId))
    .orderBy(asc(products.name))
  const [sold, prices] = await Promise.all([
    soldBaseByProduct(db, assignmentId),
    readRoutePrices(db, rider.warehouseId),
  ])
  return {
    assignmentId,
    items: lines.map((line) => ({
      productId: line.productId,
      name: line.name,
      imageUrl: line.imageUrl,
      assignedQuantity: line.assigned,
      remainingQuantity: remainingBase(
        line.assigned,
        sold.get(line.productId) ?? 0,
      ),
      presentations: prices
        .filter((p) => p.productId === line.productId && p.priceCents != null)
        .map((p) => ({
          id: p.presentationId,
          name: p.presentationName,
          factor: p.factor,
          priceCents: p.priceCents!,
        })),
    })),
  }
}

/** Active customers of the rider's warehouse matching `q`, with their rules. */
export async function listRiderCustomers(rider: SignedRider, q: string) {
  const term = q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)
  const rows = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .where(
      and(
        eq(customers.warehouseId, rider.warehouseId),
        eq(customers.active, true),
        term ? sql`${customers.name} ilike ${`%${term}%`}` : undefined,
      ),
    )
    .orderBy(asc(sql`lower(${customers.name})`))
    .limit(30)
  const rules = rows.length
    ? await db
        .select()
        .from(customerCommercialRules)
        .where(
          inArray(
            customerCommercialRules.customerId,
            rows.map((row) => row.id),
          ),
        )
    : []
  return rows.map((row) => ({
    ...row,
    rules: rules
      .filter((rule) => rule.customerId === row.id)
      .map((rule) => ({
        presentationId: rule.presentationId,
        minQuantity: rule.minQuantity,
        discountBps: rule.discountBps,
        priceCents: rule.priceCents,
      })),
  }))
}

async function readSales(
  executor: Executor,
  where: ReturnType<typeof and>,
): Promise<Array<SaleView>> {
  const heads = await executor
    .select({
      id: riderSales.id,
      saleId: riderSales.saleKey,
      assignmentId: riderSales.assignmentId,
      customerId: riderSales.customerId,
      customerName: customers.name,
      soldAt: riderSales.soldAt,
      totalCents: riderSales.totalCents,
      cashReceivedCents: riderSales.cashReceivedCents,
    })
    .from(riderSales)
    .leftJoin(customers, eq(customers.id, riderSales.customerId))
    .where(where)
    .orderBy(desc(riderSales.soldAt), desc(riderSales.id))
  if (!heads.length) return []
  const lines = await executor
    .select({
      saleId: riderSaleLines.saleId,
      productId: riderSaleLines.productId,
      productName: products.name,
      presentationId: riderSaleLines.presentationId,
      presentationName: presentations.name,
      quantity: riderSaleLines.quantity,
      baseQuantity: riderSaleLines.baseQuantity,
      listPriceCents: riderSaleLines.listPriceCents,
      unitPriceCents: riderSaleLines.unitPriceCents,
      lineCents: riderSaleLines.lineCents,
    })
    .from(riderSaleLines)
    .innerJoin(products, eq(products.id, riderSaleLines.productId))
    .innerJoin(
      presentations,
      eq(presentations.id, riderSaleLines.presentationId),
    )
    .where(
      inArray(
        riderSaleLines.saleId,
        heads.map((head) => head.id),
      ),
    )
    .orderBy(asc(products.name), asc(riderSaleLines.id))
  return heads.map((head) => ({
    ...head,
    customerName: head.customerName ?? publicCustomerName,
    changeCents: head.cashReceivedCents - head.totalCents,
    lines: lines
      .filter((line) => line.saleId === head.id)
      .map(({ saleId: _saleId, ...line }) => line),
  }))
}

/** The rider's sales of today (business day), newest first. */
export async function listRiderSales(rider: SignedRider) {
  const since = new Date(now().getTime() - 36 * 3_600_000)
  const today = businessDate()
  const sales = (
    await readSales(
      db,
      and(eq(riderSales.riderId, rider.riderId), gte(riderSales.soldAt, since)),
    )
  ).filter((sale) => businessDate(sale.soldAt) === today)
  return {
    totalCents: sales.reduce((sum, sale) => sum + sale.totalCents, 0),
    sales,
  }
}

/** Every sale declared on an assignment (web detail and settlement prefill). */
export async function listAssignmentSales(
  executor: Executor,
  assignmentId: string,
): Promise<Array<SaleView>> {
  if (!isUuid(assignmentId)) return []
  return readSales(executor, eq(riderSales.assignmentId, assignmentId))
}

export type CreateSaleInput = {
  saleId: string
  customerId?: string | null
  lines: ReadonlyArray<{ presentationId: string; quantity: number }>
  cashReceivedCents: number
  soldAt?: Date | null
}

const invalid = (message: string) => new AppError('invalid', message)

async function findSale(executor: Executor, riderId: string, saleKey: string) {
  const id = (
    await executor
      .select({ id: riderSales.id })
      .from(riderSales)
      .where(
        and(eq(riderSales.riderId, riderId), eq(riderSales.saleKey, saleKey)),
      )
  ).at(0)?.id
  return id ? (await readSales(executor, eq(riderSales.id, id))).at(0) : null
}

/**
 * Records a declared sale on the rider's open assignment. Idempotent by
 * `saleId`: a replay returns the stored sale. Quantities are checked against
 * what is left on the truck under the assignment lock.
 */
export async function createRiderSale(
  rider: SignedRider,
  input: CreateSaleInput,
): Promise<SaleView & { replayed: boolean }> {
  const saleKey = input.saleId.trim()
  if (!saleKey || saleKey.length > 100) throw invalid('La venta no es válida.')
  const replay = await findSale(db, rider.riderId, saleKey)
  if (replay) return { ...replay, replayed: true }
  if (!input.lines.length) throw invalid('Agrega al menos un producto.')
  const lines = mergeLines(input.lines)
  if (
    lines.some(
      (line) =>
        !isUuid(line.presentationId) ||
        !Number.isSafeInteger(line.quantity) ||
        line.quantity < 1,
    )
  ) {
    throw invalid('Revisa los productos de la venta.')
  }
  if (input.customerId != null && !isUuid(input.customerId)) {
    throw new AppError('not_found', 'No encontramos a ese cliente.')
  }
  const soldAt = effectiveMarkedAt(input.soldAt, now())
  const createdId = await db.transaction(async (tx: Tx) => {
    const assignment = (
      await tx
        .select({ id: riderAssignments.id })
        .from(riderAssignments)
        .where(
          and(
            eq(riderAssignments.riderId, rider.riderId),
            eq(riderAssignments.status, 'En ruta'),
          ),
        )
        .for('update')
    ).at(0)
    if (!assignment) throw noLoad()
    if (input.customerId) {
      const customer = (
        await tx
          .select({ id: customers.id })
          .from(customers)
          .where(
            and(
              eq(customers.id, input.customerId),
              eq(customers.warehouseId, rider.warehouseId),
              eq(customers.active, true),
            ),
          )
      ).at(0)
      if (!customer) {
        throw new AppError('not_found', 'No encontramos a ese cliente.')
      }
    }
    const rows = await tx
      .select({
        presentationId: presentations.id,
        presentationName: presentations.name,
        factor: presentations.factor,
        active: presentations.active,
        productId: products.id,
        productName: products.name,
      })
      .from(presentations)
      .innerJoin(products, eq(products.id, presentations.productId))
      .where(
        inArray(
          presentations.id,
          lines.map((line) => line.presentationId),
        ),
      )
    const load = await tx
      .select({
        productId: riderAssignmentLines.productId,
        assigned: riderAssignmentLines.assignedQuantity,
      })
      .from(riderAssignmentLines)
      .where(eq(riderAssignmentLines.assignmentId, assignment.id))
    const sold = await soldBaseByProduct(tx, assignment.id)
    const prices = new Map(
      (await readRoutePrices(tx, rider.warehouseId)).map((row) => [
        row.presentationId,
        row.priceCents,
      ]),
    )
    const wanted = new Map<string, number>()
    const priced: Array<SaleLineView> = []
    for (const line of lines) {
      const row = rows.find((r) => r.presentationId === line.presentationId)
      const assigned = row
        ? load.find((l) => l.productId === row.productId)?.assigned
        : undefined
      if (!row || !row.active || assigned === undefined) {
        throw invalid('Ese producto no está en tu carga.')
      }
      const list = prices.get(row.presentationId)
      if (list == null) {
        throw new AppError(
          'conflict',
          `${row.productName} no tiene precio en este almacén.`,
        )
      }
      const base = line.quantity * row.factor
      const total = (wanted.get(row.productId) ?? 0) + base
      wanted.set(row.productId, total)
      if (total > remainingBase(assigned, sold.get(row.productId) ?? 0)) {
        throw new AppError(
          'conflict',
          `No te queda suficiente de ${row.productName}.`,
        )
      }
      const unit = input.customerId
        ? (
            await resolveCustomerPrice(
              {
                customerId: input.customerId,
                presentationId: row.presentationId,
                quantity: line.quantity,
                listPriceCents: list,
              },
              tx,
            )
          ).unitPriceCents
        : list
      priced.push({
        productId: row.productId,
        productName: row.productName,
        presentationId: row.presentationId,
        presentationName: row.presentationName,
        quantity: line.quantity,
        baseQuantity: base,
        listPriceCents: list,
        unitPriceCents: unit,
        lineCents: unit * line.quantity,
      })
    }
    const totalCents = priced.reduce((sum, line) => sum + line.lineCents, 0)
    if (totalCents <= 0 || totalCents > 2_000_000_000) {
      throw invalid('El total de la venta no es válido.')
    }
    if (
      !Number.isSafeInteger(input.cashReceivedCents) ||
      input.cashReceivedCents < totalCents
    ) {
      throw invalid('El efectivo recibido no cubre el total.')
    }
    const created = (
      await tx
        .insert(riderSales)
        .values({
          assignmentId: assignment.id,
          riderId: rider.riderId,
          customerId: input.customerId ?? null,
          saleKey,
          soldAt,
          totalCents,
          cashReceivedCents: input.cashReceivedCents,
        })
        .onConflictDoNothing()
        .returning({ id: riderSales.id })
    ).at(0)
    if (!created) return null
    await tx.insert(riderSaleLines).values(
      priced.map((line) => ({
        saleId: created.id,
        productId: line.productId,
        presentationId: line.presentationId,
        quantity: line.quantity,
        baseQuantity: line.baseQuantity,
        listPriceCents: line.listPriceCents,
        unitPriceCents: line.unitPriceCents,
        lineCents: line.lineCents,
      })),
    )
    return created.id
  })
  const stored = await findSale(db, rider.riderId, saleKey)
  if (!stored) throw invalid('No pudimos guardar la venta.')
  return { ...stored, replayed: createdId === null }
}

/** Declared sold base units per product and the cash of an assignment's sales. */
export async function assignmentSalesTotals(
  executor: Executor,
  assignmentId: string,
) {
  const sales = await listAssignmentSales(executor, assignmentId)
  const soldByProduct = new Map<string, number>()
  for (const sale of sales) {
    for (const line of sale.lines) {
      soldByProduct.set(
        line.productId,
        (soldByProduct.get(line.productId) ?? 0) + line.baseQuantity,
      )
    }
  }
  return {
    soldByProduct,
    cashCents: sales.reduce((sum, sale) => sum + sale.totalCents, 0),
    count: sales.length,
  }
}

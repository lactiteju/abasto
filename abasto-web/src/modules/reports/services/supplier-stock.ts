import { sql } from 'drizzle-orm'
import { db } from '#/db'
import type { Actor } from '#/modules/access/lib/policy'
import { orderCode } from '#/modules/inventory/lib/order-code'
import { businessDate } from '#/modules/orders/services/clock'
import { addDays, dayRange } from '#/modules/reports/lib/period'
import {
  boxesOf,
  presentationsOf,
} from '#/modules/reports/services/product-boxes'
import {
  inRange,
  localDay,
  reportWarehouses,
  uuidList,
} from '#/modules/reports/services/report-scope'
import type {
  InventoryAtCost,
  InventoryAtCostInput,
  InventoryAtCostRow,
  PendingOrderValue,
  SupplierEntries,
  SupplierEntriesInput,
} from '#/modules/reports/types/supplier-stock'

type StockRow = {
  product_id: string
  warehouse_id: string
  units: string
  value: string
}
type EntryRow = {
  purchase_id: string
  product_id: string
  day: string
  reference: string
  folio: number
  warehouse: string
  units: string
}
type ProductRow = { id: string; name: string; sku: string; unit: string }

const twoDecimals = (value: number) => Math.round(value * 100) / 100
const sum = (values: ReadonlyArray<number>) =>
  values.reduce((total, value) => total + value, 0)

const ofSupplier = (supplierId: string | undefined) =>
  supplierId ? sql`and p.supplier_id::text = ${supplierId}` : sql``

/**
 * Stock at the end of a business day per product and warehouse, rebuilt from
 * the ledger, valued at what each lot cost (as the inventory cards do).
 */
async function stockAt(
  day: string,
  warehouseIds: ReadonlyArray<string>,
  supplierId?: string,
) {
  const result = await db.execute<StockRow>(sql`
    with held as (
      select m.lot_id, sum(m.quantity) as units
      from stock_movements m
      where m.warehouse_id in (${uuidList(warehouseIds)})
        and ${localDay(sql`m.created_at`)} <= ${day}::date
      group by m.lot_id
      having sum(m.quantity) <> 0
    )
    select l.product_id::text as product_id,
      l.warehouse_id::text as warehouse_id,
      sum(h.units)::bigint as units,
      sum(round(h.units::numeric * l.received_cost_cents / l.received_quantity))::bigint
        as value
    from held h
      join lots l on l.id = h.lot_id
      join products p on p.id = l.product_id
    where true ${ofSupplier(supplierId)}
    group by l.product_id, l.warehouse_id`)
  return result.rows.map((row) => ({
    productId: row.product_id,
    warehouseId: row.warehouse_id,
    units: Number(row.units),
    valueCents: Number(row.value),
  }))
}

/** Products in catalog order with their pieces per box. */
async function productsOf(ids: ReadonlyArray<string>) {
  if (!ids.length) return []
  const [products, presentations] = await Promise.all([
    db.execute<ProductRow>(sql`
      select id::text as id, name, sku, unit from products
      where id in (${uuidList(ids)}) order by name, sku`),
    presentationsOf(ids),
  ])
  const boxes = boxesOf(
    presentations,
    new Map(products.rows.map((row) => [row.id, row.unit])),
  )
  return products.rows.map(({ id, name, sku }) => ({
    productId: id,
    name,
    sku,
    boxFactor: boxes.get(id)?.factor ?? 1,
  }))
}

/**
 * What entered from suppliers in a range: per product, the stock it started
 * with and the boxes of each delivery. Deliveries are the `purchase` movements
 * (orders, extras, replacements and direct purchases), so damaged boxes, which
 * never enter stock, and transfers are left out.
 */
export async function getSupplierEntries(
  actor: Actor,
  input: SupplierEntriesInput,
): Promise<SupplierEntries> {
  const range = dayRange(input.from, input.to, businessDate())
  const ids = (
    await reportWarehouses(
      actor,
      input.warehouseId ? [input.warehouseId] : undefined,
    )
  ).map((item) => item.id)
  const openingDay = addDays(range.from, -1)
  const [opening, entered] = await Promise.all([
    stockAt(openingDay, ids, input.supplierId),
    db.execute<EntryRow>(sql`
      select pu.id::text as purchase_id, m.product_id::text as product_id,
        to_char(${localDay(sql`m.created_at`)}, 'YYYY-MM-DD') as day,
        pu.reference, pu.folio, w.name as warehouse,
        sum(m.quantity)::bigint as units
      from stock_movements m
        join purchases pu on pu.id::text = m.reference
        join warehouses w on w.id = m.warehouse_id
        join products p on p.id = m.product_id
      where m.type = 'purchase' and m.warehouse_id in (${uuidList(ids)})
        and ${inRange(sql`m.created_at`, range)} ${ofSupplier(input.supplierId)}
      group by 1, 2, 3, 4, 5, 6
      order by min(m.created_at), pu.folio`),
  ])
  const openingUnits = new Map<string, number>()
  for (const row of opening) {
    openingUnits.set(
      row.productId,
      (openingUnits.get(row.productId) ?? 0) + row.units,
    )
  }
  const deliveries = new Map<
    string,
    {
      day: string
      label: string
      warehouse: string
      units: Map<string, number>
    }
  >()
  for (const row of entered.rows) {
    const key = `${row.day} ${row.purchase_id}`
    const delivery = deliveries.get(key) ?? {
      day: row.day,
      label: orderCode(row),
      warehouse: row.warehouse,
      units: new Map<string, number>(),
    }
    delivery.units.set(row.product_id, Number(row.units))
    deliveries.set(key, delivery)
  }
  const columns = [...deliveries.values()]
  const products = await productsOf([
    ...new Set([
      ...openingUnits.keys(),
      ...entered.rows.map((row) => row.product_id),
    ]),
  ])
  // Summed unrounded, so totals do not drift with loose pieces.
  const exact = products.map((product) => ({
    product,
    opening: (openingUnits.get(product.productId) ?? 0) / product.boxFactor,
    boxes: columns.map(
      ({ units }) => (units.get(product.productId) ?? 0) / product.boxFactor,
    ),
  }))
  return {
    range,
    openingDay,
    deliveries: columns.map(({ day, label, warehouse }, index) => ({
      day,
      label,
      warehouse,
      boxes: twoDecimals(sum(exact.map(({ boxes }) => boxes[index]))),
    })),
    rows: exact.map((row) => ({
      ...row.product,
      openingBoxes: twoDecimals(row.opening),
      boxes: row.boxes.map(twoDecimals),
      totalBoxes: twoDecimals(row.opening + sum(row.boxes)),
    })),
    totals: {
      openingBoxes: twoDecimals(sum(exact.map((row) => row.opening))),
      totalBoxes: twoDecimals(
        sum(exact.map((row) => row.opening + sum(row.boxes))),
      ),
    },
  }
}

/** Orders placed by the end of a day and not received by then, cancelled ones aside. */
async function pendingOrdersAt(
  day: string,
  warehouseIds: ReadonlyArray<string>,
  supplierId?: string,
): Promise<Array<PendingOrderValue>> {
  const supplier = supplierId
    ? sql`and pu.supplier_id::text = ${supplierId}`
    : sql``
  const result = await db.execute<{
    reference: string
    folio: number
    warehouse: string
    expected_on: string | null
    value: string
  }>(sql`
    select pu.reference, pu.folio, w.name as warehouse,
      to_char(pu.expected_on, 'YYYY-MM-DD') as expected_on,
      (coalesce(sum(pl.total_cost_cents), 0) - pu.discount_cents)::bigint as value
    from purchases pu
      join warehouses w on w.id = pu.warehouse_id
      left join purchase_lines pl on pl.purchase_id = pu.id
    where pu.warehouse_id in (${uuidList(warehouseIds)})
      and ${localDay(sql`pu.created_at`)} <= ${day}::date
      and (pu.status = 'Pedido' or (pu.status = 'Recibido'
        and ${localDay(sql`pu.received_at`)} > ${day}::date))
      ${supplier}
    group by pu.id, w.name
    order by pu.expected_on nulls last, pu.folio`)
  return result.rows.map((row) => ({
    code: orderCode(row),
    warehouse: row.warehouse,
    expectedOn: row.expected_on,
    valueCents: Number(row.value),
  }))
}

/**
 * Stock of a day at supplier cost: the table of one warehouse (or all of
 * them), plus the orders on their way and the value held by the other
 * warehouses the actor manages.
 */
export async function getInventoryAtCost(
  actor: Actor,
  input: InventoryAtCostInput,
): Promise<InventoryAtCost> {
  const { to: day } = dayRange(input.day, input.day, businessDate())
  const [covered, managed] = await Promise.all([
    reportWarehouses(
      actor,
      input.warehouseId ? [input.warehouseId] : undefined,
    ),
    reportWarehouses(actor),
  ])
  const ids = managed.map((item) => item.id)
  const [stock, pendingOrders] = await Promise.all([
    stockAt(day, ids, input.supplierId),
    pendingOrdersAt(day, ids, input.supplierId),
  ])
  const inTable = new Set(covered.map((item) => item.id))
  const held = new Map<string, { units: number; valueCents: number }>()
  for (const row of stock) {
    if (!inTable.has(row.warehouseId)) continue
    const current = held.get(row.productId) ?? { units: 0, valueCents: 0 }
    held.set(row.productId, {
      units: current.units + row.units,
      valueCents: current.valueCents + row.valueCents,
    })
  }
  let exactBoxes = 0
  const rows = (await productsOf([...held.keys()])).map(
    ({ boxFactor, ...product }): InventoryAtCostRow => {
      const { units, valueCents } = held.get(product.productId)!
      const boxes = units / boxFactor
      exactBoxes += boxes
      return {
        ...product,
        boxes: twoDecimals(boxes),
        costPerBoxCents: Math.round(valueCents / boxes),
        valueCents,
      }
    },
  )
  const listed = input.warehouseId
    ? managed.filter((item) => !inTable.has(item.id))
    : managed
  return {
    day,
    warehouse: input.warehouseId ? covered[0].name : null,
    rows,
    totals: {
      boxes: twoDecimals(exactBoxes),
      valueCents: sum(rows.map((row) => row.valueCents)),
    },
    pendingOrders,
    otherWarehouses: listed.map(({ id, name }) => ({
      name,
      valueCents: sum(
        stock
          .filter((row) => row.warehouseId === id)
          .map((row) => row.valueCents),
      ),
    })),
    grandTotalCents:
      sum(stock.map((row) => row.valueCents)) +
      sum(pendingOrders.map((order) => order.valueCents)),
  }
}

import { sql } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import type { Actor } from '#/modules/access/lib/policy'
import { businessDate } from '#/modules/orders/services/clock'
import { dayRange } from '#/modules/reports/lib/period'
import {
  boxesOf,
  presentationsOf,
} from '#/modules/reports/services/product-boxes'
import {
  reportWarehouses,
  uuidList,
} from '#/modules/reports/services/report-scope'
import { pickedUpLines } from '#/modules/reports/services/sales-report'
import type {
  ReportCustomer,
  SalesByProduct,
  SalesByProductInput,
  SalesByProductRow,
} from '#/modules/reports/types/sales-by-product'

type ProductRow = {
  id: string
  name: string
  sku: string
  unit: string
  units: string
  revenue: string
  cost: string
}

const twoDecimals = (value: number) => Math.round(value * 100) / 100

/** Name of a customer or supplier chosen as a filter; a stranger id is refused. */
async function nameOf(
  table: 'customers' | 'suppliers',
  id: string | undefined,
): Promise<string | null> {
  if (!id) return null
  // Compared as text so a malformed id is "not found" instead of a failed cast.
  const result = await db.execute<{ name: string }>(
    sql`select name from ${sql.identifier(table)} where id::text = ${id}`,
  )
  const name = result.rows.at(0)?.name
  if (name === undefined) {
    throw new AppError(
      'invalid',
      table === 'customers'
        ? 'El cliente elegido no existe.'
        : 'El proveedor elegido no existe.',
    )
  }
  return name
}

/**
 * Sales per product in a range of business days (owner or manager): boxes sold,
 * revenue and profit of every product that sold, highest revenue first, with
 * the totals. A manager's scope is their own warehouses: a requested warehouse
 * must be one of them and, without one, only theirs are summed. Lines are the
 * sales report's (counter, store and settled rider deliveries); a customer filter keeps that customer's orders only, since
 * deliveries have no customer.
 */
export async function getSalesByProduct(
  actor: Actor,
  input: SalesByProductInput,
): Promise<SalesByProduct> {
  const range = dayRange(input.from, input.to, businessDate())
  const warehouses = await reportWarehouses(
    actor,
    input.warehouseId ? [input.warehouseId] : undefined,
  )
  const [customer, supplier] = await Promise.all([
    nameOf('customers', input.customerId),
    nameOf('suppliers', input.supplierId),
  ])
  const result = await db.execute<ProductRow>(sql`
    with lines as (${pickedUpLines(
      range,
      warehouses.map((item) => item.id),
      input.supplierId,
      input.customerId,
    )})
    select coalesce(p.id::text, 'delivery-fee') as id,
      coalesce(p.name, 'Envío a domicilio') as name,
      coalesce(p.sku, '') as sku, coalesce(p.unit, '') as unit,
      sum(s.base_quantity)::bigint as units,
      sum(s.line_total_cents)::bigint as revenue,
      round(sum(s.cost))::bigint as cost
    from lines s left join products p on p.id = s.product_id
    group by p.id, p.name, p.sku, p.unit
    order by sum(s.line_total_cents) desc, p.name, p.sku`)
  const sold = result.rows
  const boxes = boxesOf(
    await presentationsOf(
      sold.map((row) => row.id).filter((id) => id !== 'delivery-fee'),
    ),
    new Map(sold.map((row) => [row.id, row.unit])),
  )
  let exactBoxes = 0
  const rows = sold.map((row): SalesByProductRow => {
    const exact = Number(row.units) / (boxes.get(row.id)?.factor ?? 1)
    exactBoxes += exact
    return {
      productId: row.id,
      sku: row.sku,
      name: row.name,
      boxes: twoDecimals(exact),
      revenueCents: Number(row.revenue),
      profitCents: Number(row.revenue) - Number(row.cost),
    }
  })
  return {
    filters: {
      from: range.from,
      to: range.to,
      warehouse: input.warehouseId ? warehouses[0].name : null,
      customer,
      supplier,
    },
    rows,
    totals: {
      boxes: twoDecimals(exactBoxes),
      revenueCents: rows.reduce((sum, row) => sum + row.revenueCents, 0),
      profitCents: rows.reduce((sum, row) => sum + row.profitCents, 0),
    },
  }
}

/** Active customers for the report's customer select (owner or manager). */
export async function listReportCustomers(
  actor: Actor,
  warehouseId?: string,
): Promise<Array<ReportCustomer>> {
  // Only customers of warehouses the actor manages (or the one requested).
  const managed = await reportWarehouses(
    actor,
    warehouseId ? [warehouseId] : undefined,
  )
  const result = await db.execute<{ id: string; name: string }>(
    sql`select id::text as id, name from customers
      where active and warehouse_id in (${uuidList(managed.map(({ id }) => id))})
      order by name`,
  )
  return result.rows
}

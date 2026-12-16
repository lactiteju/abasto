import { parsePesos } from '#/modules/pricing/lib/money'
import type { PieceCostAmounts } from '#/modules/pricing/lib/piece-cost-draft'
import type { PriceRow } from '#/modules/pricing/services/price-reads'

export type PriceTableRow = PriceRow & { supplierId: string | null }

/** Prices of the selected warehouse plus the warehouses the actor may switch to. */
export type PricingOverview = {
  warehouses: Array<{
    id: string
    name: string
    /** Manager of this warehouse (or owner): may read supplier costs. */
    canManage: boolean
    /** Owner only: may change sale prices and supplier costs. */
    canEditPrices: boolean
  }>
  selectedId: string | null
  rows: Array<PriceRow>
  /** Supplier cost per product in the selected warehouse; absent means none set. */
  costs: Record<string, PieceCostAmounts>
}

export const originLabels = {
  own: 'Propio',
  none: 'Sin precio',
} as const

export function joinProducts(
  rows: ReadonlyArray<PriceRow>,
  products: ReadonlyArray<{ id: string; supplierId: string | null }>,
): Array<PriceTableRow> {
  const suppliers = new Map(products.map((p) => [p.id, p.supplierId]))
  return rows.map((row) => ({
    ...row,
    supplierId: suppliers.get(row.productId) ?? null,
  }))
}

export type ProductGroup = {
  productId: string
  productName: string
  sku: string
  category: string
  rows: Array<PriceTableRow>
}

/** Rows arrive ordered by product; consecutive rows share a group. */
export function groupByProduct(rows: ReadonlyArray<PriceTableRow>) {
  const groups = new Map<string, ProductGroup>()
  for (const row of rows) {
    const group = groups.get(row.productId) ?? {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      category: row.category,
      rows: [],
    }
    group.rows.push(row)
    groups.set(row.productId, group)
  }
  return [...groups.values()]
}

/** Product id → its presentation prices, so each catalog card finds its own. */
export function pricesByProduct(rows: ReadonlyArray<PriceTableRow>) {
  return new Map(groupByProduct(rows).map((group) => [group.productId, group]))
}

/** Typed prices that differ from the current one, plus per-row parse errors. */
export function pendingPrices(
  rows: ReadonlyArray<PriceTableRow>,
  edits: Readonly<Record<string, string>>,
) {
  const prices: Array<{ presentationId: string; priceCents: number }> = []
  const errors: Record<string, string> = {}
  for (const row of rows) {
    const text = (edits[row.presentationId] as string | undefined)?.trim()
    if (!text) continue
    const parsed = parsePesos(text)
    if (!parsed.ok) errors[row.presentationId] = parsed.message
    else if (parsed.value !== row.priceCents || row.origin !== 'own') {
      prices.push({
        presentationId: row.presentationId,
        priceCents: parsed.value,
      })
    }
  }
  return { prices, errors }
}

/** Typed rider-route prices that differ from the current one, plus per-row parse errors. */
export function pendingRoutePrices(
  rows: ReadonlyArray<PriceTableRow>,
  edits: Readonly<Record<string, string>>,
) {
  const prices: Array<{
    presentationId: string
    priceCents: number
    channel: 'route'
  }> = []
  const errors: Record<string, string> = {}
  for (const row of rows) {
    const text = (edits[row.presentationId] as string | undefined)?.trim()
    if (!text) continue
    const parsed = parsePesos(text)
    if (!parsed.ok) errors[row.presentationId] = parsed.message
    else if (parsed.value !== row.routeCents) {
      prices.push({
        presentationId: row.presentationId,
        priceCents: parsed.value,
        channel: 'route',
      })
    }
  }
  return { prices, errors }
}

/** Hint of the price input: the current price, or that there is none. */
export function pricePlaceholder(row: PriceTableRow) {
  if (row.priceCents === null) return 'Sin precio'
  return (row.priceCents / 100).toFixed(2)
}

/** Hint of the route price input: its own price, or that it follows the counter. */
export function routePlaceholder(row: PriceTableRow) {
  if (row.routeCents == null) return 'Igual que mostrador'
  return (row.routeCents / 100).toFixed(2)
}

/** Only an own price has been set (and so recorded) in this warehouse. */
export const hasOwnPriceHistory = (row: PriceTableRow) => row.origin === 'own'

export type RouteDisplay = {
  /** Effective rider-route price; null when nothing prices the presentation. */
  cents: number | null
  /** True when the product's route price is not its own (follows the counter). */
  sameAsCounter: boolean
}

/**
 * Route price shown per presentation of one product: its own, else the counter
 * price. A piece without its own route price is prorated from the route box
 * when the product has one, so route and counter prices are never mixed.
 */
export function routeDisplay(
  rows: ReadonlyArray<PriceTableRow>,
): Map<string, RouteDisplay> {
  const box = rows
    .filter((r) => r.routeCents != null && r.factor > 1)
    .sort((a, b) => b.factor - a.factor)
    .at(0)
  return new Map(
    rows.map((r): [string, RouteDisplay] => {
      if (r.routeCents != null)
        return [r.presentationId, { cents: r.routeCents, sameAsCounter: false }]
      if (r.factor === 1 && box?.routeCents != null)
        return [
          r.presentationId,
          {
            cents: Math.round(box.routeCents / box.factor),
            sameAsCounter: false,
          },
        ]
      return [r.presentationId, { cents: r.priceCents, sameAsCounter: true }]
    }),
  )
}

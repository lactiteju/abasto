/** "Reporte de ventas": sales per product in a chosen range. Money is integer cents. */

export type SalesByProductFilters = {
  from: string
  to: string
  /** Names of the chosen filters; null means "Todos". */
  warehouse: string | null
  customer: string | null
  supplier: string | null
}

export type SalesByProductRow = {
  productId: string
  sku: string
  name: string
  /** Base units ÷ box factor, two decimals (fractions allowed). */
  boxes: number
  revenueCents: number
  profitCents: number
}

export type SalesByProductTotals = {
  boxes: number
  revenueCents: number
  profitCents: number
}

export type SalesByProduct = {
  filters: SalesByProductFilters
  /** Only products with sales, highest revenue first. */
  rows: Array<SalesByProductRow>
  totals: SalesByProductTotals
}

export type SalesByProductInput = {
  from: string
  to: string
  warehouseId?: string
  supplierId?: string
  customerId?: string
}

/** Option of the customer select. */
export type ReportCustomer = { id: string; name: string }

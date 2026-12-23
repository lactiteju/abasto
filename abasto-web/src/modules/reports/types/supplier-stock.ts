import type { DateRange } from '#/modules/reports/types/reports'

export type SupplierEntriesInput = DateRange & {
  warehouseId?: string
  supplierId?: string
}

/**
 * One column of entries: what a purchase put in stock on one day, or what one
 * warehouse received from another on one day.
 */
export type SupplierDelivery = {
  kind: 'supplier' | 'transfer'
  day: string
  /** The order's reference, else its `PED-0001` folio; "Traspaso de <origin>". */
  label: string
  /** The receiving warehouse: two may receive on the same day. */
  warehouse: string
  boxes: number
}

export type SupplierEntriesRow = {
  productId: string
  name: string
  sku: string
  /** Pieces per box. */
  boxFactor: number
  /** Stock when the range starts. */
  openingBoxes: number
  /** Boxes of each delivery, in the order of `deliveries`. */
  boxes: Array<number>
  /** Opening stock plus every delivery and transfer. */
  totalBoxes: number
}

export type SupplierEntries = {
  range: DateRange
  /** The day before the range: its closing stock opens the report. */
  openingDay: string
  deliveries: Array<SupplierDelivery>
  rows: Array<SupplierEntriesRow>
  totals: { openingBoxes: number; totalBoxes: number }
}

export type InventoryAtCostInput = {
  /** Stock at the end of this business day. */
  day: string
  warehouseId?: string
  supplierId?: string
}

export type InventoryAtCostRow = {
  productId: string
  name: string
  sku: string
  boxes: number
  /** What a box in stock cost on average, from the lots that hold it. */
  costPerBoxCents: number
  valueCents: number
}

export type PendingOrderValue = {
  code: string
  warehouse: string
  expectedOn: string | null
  /** What is left to pay: net cost less the discount taken on the order. */
  valueCents: number
}

export type InventoryAtCost = {
  day: string
  /** Warehouse of the table; null when it covers every warehouse. */
  warehouse: string | null
  rows: Array<InventoryAtCostRow>
  totals: { boxes: number; valueCents: number }
  pendingOrders: Array<PendingOrderValue>
  /**
   * Stock value of the warehouses outside the table or, when the table covers
   * them all, its breakdown by warehouse.
   */
  otherWarehouses: Array<{ name: string; valueCents: number }>
  /** Every warehouse's stock plus the pending orders. */
  grandTotalCents: number
}

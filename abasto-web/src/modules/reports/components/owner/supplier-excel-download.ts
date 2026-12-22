import { unwrap } from '#/lib/boundary'
import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import {
  inventoryAtCostFn,
  supplierEntriesFn,
} from '#/modules/reports/server/supplier-stock'

export type SupplierExcelKind = 'entries' | 'cost'

/**
 * Loads and saves one of the supplier Excel files: the deliveries of the range
 * on screen, or the stock at cost on its last day. ExcelJS loads on click.
 */
export async function downloadSupplierExcel(
  kind: SupplierExcelKind,
  filters: {
    from: string
    to: string
    warehouseId?: string
    supplierId?: string
  },
  meta: MonthlyExportMeta,
) {
  if (kind === 'entries') {
    const report = unwrap(await supplierEntriesFn({ data: filters }))
    const xlsx = await import('#/modules/reports/lib/supplier-stock-xlsx')
    return xlsx.downloadSupplierEntriesXlsx(report, meta)
  }
  const { to: day, warehouseId, supplierId } = filters
  const report = unwrap(
    await inventoryAtCostFn({ data: { day, warehouseId, supplierId } }),
  )
  const xlsx = await import('#/modules/reports/lib/supplier-stock-xlsx')
  return xlsx.downloadInventoryAtCostXlsx(report, meta)
}

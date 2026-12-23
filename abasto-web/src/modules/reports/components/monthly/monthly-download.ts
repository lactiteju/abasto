import { unwrap } from '#/lib/boundary'
import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import {
  inventoryAtCostFn,
  supplierEntriesFn,
} from '#/modules/reports/server/supplier-stock'
import type { MonthlyResults } from '#/modules/reports/types/monthly-results'

export type MonthlyDownloadKind = 'daily' | 'boxes' | 'entries' | 'cost'
export type MonthlyDownloadFormat = 'xlsx' | 'pdf'

/**
 * Saves one report of the month on screen. Sales come from `data`; deliveries
 * run to its `through` day and the stock is that day's, both loaded here.
 * ExcelJS and jsPDF load on click, outside the first bundle.
 */
export async function downloadMonthly(
  kind: MonthlyDownloadKind,
  format: MonthlyDownloadFormat,
  data: MonthlyResults,
  filters: { warehouseId?: string; supplierId?: string },
  meta: MonthlyExportMeta,
) {
  if (kind === 'daily' || kind === 'boxes') {
    if (format === 'xlsx') {
      const xlsx = await import('#/modules/reports/lib/monthly-results-xlsx')
      return kind === 'daily'
        ? xlsx.downloadDailySalesXlsx(data, meta)
        : xlsx.downloadBoxesXlsx(data, meta)
    }
    const pdf = await import('#/modules/reports/lib/monthly-results-pdf')
    return kind === 'daily'
      ? pdf.downloadDailySalesPdf(data, meta)
      : pdf.downloadBoxesPdf(data, meta)
  }
  const { from } = data.range
  const to = data.through
  if (kind === 'entries') {
    const report = unwrap(
      await supplierEntriesFn({ data: { from, to, ...filters } }),
    )
    if (format === 'xlsx') {
      const xlsx = await import('#/modules/reports/lib/supplier-stock-xlsx')
      return xlsx.downloadSupplierEntriesXlsx(report, meta)
    }
    const pdf = await import('#/modules/reports/lib/supplier-stock-pdf')
    return pdf.downloadSupplierEntriesPdf(report, meta)
  }
  const report = unwrap(
    await inventoryAtCostFn({ data: { day: to, ...filters } }),
  )
  if (format === 'xlsx') {
    const xlsx = await import('#/modules/reports/lib/supplier-stock-xlsx')
    return xlsx.downloadInventoryAtCostXlsx(report, meta)
  }
  const pdf = await import('#/modules/reports/lib/supplier-stock-pdf')
  return pdf.downloadInventoryAtCostPdf(report, meta)
}

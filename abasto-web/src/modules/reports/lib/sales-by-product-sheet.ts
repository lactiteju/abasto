import { formatCents } from '#/modules/pricing/lib/money'
import { boxesLabel } from '#/modules/reports/lib/monthly-results-sheet'
import { longRangeLabel } from '#/modules/reports/lib/period'
import type { SalesByProduct } from '#/modules/reports/types/sales-by-product'

export const salesReportTitle = 'Reporte de ventas'

export const salesReportColumns = [
  'SKU',
  'Producto',
  'Cajas vendidas',
  'Total de venta',
  'Total ganancia',
] as const

/** The four lines under the title; the screen and both files print the same. */
export const salesFilterLines = (
  report: SalesByProduct,
): Array<[label: string, value: string]> => [
  ['Periodo', longRangeLabel(report.filters)],
  ['Agencia', report.filters.warehouse ?? 'Todas'],
  ['Cliente', report.filters.customer ?? 'Todos'],
  ['Proveedor', report.filters.supplier ?? 'Todos'],
]

/** Cells of a product row as text. */
export const salesRowCells = (row: SalesByProduct['rows'][number]) => [
  row.sku,
  row.name,
  boxesLabel(row.boxes),
  formatCents(row.revenueCents),
  formatCents(row.profitCents),
]

/** Cells of the totals row as text; it sits under Producto. */
export const salesTotalCells = (totals: SalesByProduct['totals']) => [
  '',
  'Total',
  boxesLabel(totals.boxes),
  formatCents(totals.revenueCents),
  formatCents(totals.profitCents),
]

/** ventas-2026-11-01-al-2026-11-25.pdf (one day: ventas-2026-11-25.pdf). */
export const salesFilename = (
  { from, to }: SalesByProduct['filters'],
  extension: 'pdf' | 'xlsx',
) => `ventas-${from === to ? to : `${from}-al-${to}`}.${extension}`

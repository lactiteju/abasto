import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import type { PdfDocument } from '#/modules/reports/lib/pdf-report'
import {
  salesFilename,
  salesFilterLines,
  salesReportColumns,
  salesReportTitle,
  salesRowCells,
  salesTotalCells,
} from '#/modules/reports/lib/sales-by-product-sheet'
import type { SalesByProduct } from '#/modules/reports/types/sales-by-product'

/** The report as a document for `downloadPdfReport`: filters header, table, totals. */
export function buildSalesPdf(
  report: SalesByProduct,
  meta: MonthlyExportMeta,
): PdfDocument {
  const by = meta.generatedBy ? ` · por ${meta.generatedBy}` : ''
  return {
    heading: `${meta.business} · ${salesReportTitle}`,
    lines: [
      ...salesFilterLines(report).map(([label, value]) => `${label}: ${value}`),
      `Generado ${meta.generatedAt}${by}`,
    ],
    filename: salesFilename(report.filters, 'pdf'),
    footer: meta.business,
    sections: [
      {
        title: 'Ventas por producto',
        head: [...salesReportColumns],
        rows: report.rows.map(salesRowCells),
        foot: salesTotalCells(report.totals),
        empty: 'No hay ventas con estos filtros.',
      },
    ],
  }
}

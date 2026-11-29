import { downloadBlob } from '#/modules/reports/lib/csv'
import { boxesNumFmt } from '#/modules/reports/lib/monthly-results-sheet'
import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import {
  fill,
  moneyFormat,
  plum,
  xlsxType,
} from '#/modules/reports/lib/monthly-results-xlsx'
import {
  salesFilename,
  salesFilterLines,
  salesReportColumns,
  salesReportTitle,
} from '#/modules/reports/lib/sales-by-product-sheet'
import type { SalesByProduct } from '#/modules/reports/types/sales-by-product'

const dollars = (cents: number) => cents / 100
const grey = { color: { argb: 'FF74686A' } }

/** Bytes of the workbook; ExcelJS loads here, on demand. */
export async function buildSalesXlsx(
  report: SalesByProduct,
  meta: MonthlyExportMeta,
): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = meta.business
  const sheet = workbook.addWorksheet(salesReportTitle)
  sheet.getCell('A1').value = meta.business
  sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: plum } }
  sheet.getCell('A2').value = salesReportTitle
  sheet.getCell('A2').font = { bold: true, size: 12 }
  let line = 3
  for (const [label, value] of salesFilterLines(report)) {
    sheet.getCell(`A${line}`).value = `${label}: ${value}`
    sheet.getCell(`A${line}`).font = grey
    line += 1
  }
  const by = meta.generatedBy ? ` · por ${meta.generatedBy}` : ''
  sheet.getCell(`A${line}`).value = `Generado ${meta.generatedAt}${by}`
  sheet.getCell(`A${line}`).font = { ...grey, size: 9 }
  const header = line + 1
  sheet.getRow(header).values = [...salesReportColumns]
  const head = sheet.getRow(header)
  head.height = 22
  for (let column = 1; column <= 5; column += 1) {
    const cell = head.getCell(column)
    cell.fill = fill(plum)
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.alignment = {
      vertical: 'middle',
      horizontal: column <= 2 ? 'left' : 'right',
    }
  }
  sheet.columns = [
    { width: 14 },
    { width: 40 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
  ]
  const style = (row: ReturnType<typeof sheet.addRow>, boxes: number) => {
    row.getCell(3).numFmt = boxesNumFmt(boxes)
    row.getCell(4).numFmt = moneyFormat
    row.getCell(5).numFmt = moneyFormat
    for (const column of [3, 4, 5]) {
      row.getCell(column).alignment = { horizontal: 'right' }
    }
  }
  for (const item of report.rows) {
    style(
      sheet.addRow([
        item.sku,
        item.name,
        item.boxes,
        dollars(item.revenueCents),
        dollars(item.profitCents),
      ]),
      item.boxes,
    )
  }
  if (report.rows.length === 0) {
    sheet.addRow(['No hay ventas con estos filtros.'])
  } else {
    const total = sheet.addRow([
      '',
      'Total',
      report.totals.boxes,
      dollars(report.totals.revenueCents),
      dollars(report.totals.profitCents),
    ])
    style(total, report.totals.boxes)
    total.font = { bold: true }
    total.eachCell((cell) => {
      cell.border = { top: { style: 'medium', color: { argb: plum } } }
    })
  }
  sheet.views = [{ state: 'frozen', ySplit: header }]
  return workbook.xlsx.writeBuffer()
}

/** Builds and downloads the report as ventas-<period>.xlsx. */
export async function downloadSalesXlsx(
  report: SalesByProduct,
  meta: MonthlyExportMeta,
) {
  const buffer = await buildSalesXlsx(report, meta)
  downloadBlob(
    new Blob([buffer], { type: xlsxType }),
    salesFilename(report.filters, 'xlsx'),
  )
}

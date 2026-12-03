import type { Worksheet } from 'exceljs'
import { downloadBlob } from '#/modules/reports/lib/csv'
import {
  band,
  fill,
  plum,
  xlsxType,
} from '#/modules/reports/lib/monthly-results-xlsx'
import type { PdfDocument } from '#/modules/reports/lib/pdf-report'

const grey = 'FF74686A'
const widths = [38, 16, 18, 14, 14]

/** The same sheet as the printable PDF, laid out on one worksheet. */
function writeSheet(sheet: Worksheet, count: PdfDocument) {
  sheet.getCell('A1').value = count.heading
  sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: plum } }
  count.lines.forEach((line, index) => {
    const cell = sheet.getCell(2 + index, 1)
    cell.value = line
    cell.font = { color: { argb: grey } }
  })
  sheet.columns = widths.map((width) => ({ width }))
  for (const section of count.sections) {
    sheet.addRow([])
    const title = sheet.addRow([section.title])
    title.font = { bold: true, size: 12, color: { argb: plum } }
    const head = sheet.addRow(section.head ?? [])
    head.eachCell((cell) => {
      cell.fill = fill(plum)
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.alignment = { vertical: 'middle', wrapText: true }
    })
    section.rows.forEach((values, index) => {
      const row = sheet.addRow(values)
      row.height = 22
      row.alignment = { vertical: 'middle' }
      row.eachCell({ includeEmpty: true }, (cell, column) => {
        if (column <= values.length && index % 2 === 1) cell.fill = fill(band)
        cell.border = { bottom: { style: 'hair', color: { argb: grey } } }
      })
    })
  }
}

/** Bytes of the count sheet; ExcelJS loads here, on demand. */
export async function buildInventoryCountXlsx(
  count: PdfDocument,
  business: string,
): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = business
  writeSheet(workbook.addWorksheet('Conteo'), count)
  return workbook.xlsx.writeBuffer()
}

/** `inventario-x-2026-11-18.pdf` → `.xlsx`. */
export const countXlsxFilename = (count: PdfDocument) =>
  count.filename.replace(/\.pdf$/, '.xlsx')

/** Builds and downloads the count sheet as Excel. */
export async function downloadInventoryCountXlsx(
  count: PdfDocument,
  business: string,
) {
  const buffer = await buildInventoryCountXlsx(count, business)
  downloadBlob(new Blob([buffer], { type: xlsxType }), countXlsxFilename(count))
}

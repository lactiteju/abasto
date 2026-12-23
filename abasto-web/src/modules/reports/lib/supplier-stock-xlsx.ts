import type { Row, Worksheet } from 'exceljs'
import { downloadBlob } from '#/modules/reports/lib/csv'
import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import { boxesNumFmt } from '#/modules/reports/lib/monthly-results-sheet'
import {
  band,
  fill,
  moneyFormat,
  plum,
  xlsxType,
} from '#/modules/reports/lib/monthly-results-xlsx'
import {
  entriesTotalLabel,
  inventoryAtCostFilename,
  inventoryAtCostHead,
  inventoryAtCostSheetName,
  inventoryAtCostTitle,
  noInventory,
  noSupplierEntries,
  severalWarehouses,
  summaryLines,
  supplierEntriesFilename,
  supplierEntriesHead,
  supplierEntriesSheetName,
  supplierEntriesTitle,
  transferGreen,
  transferTint,
} from '#/modules/reports/lib/supplier-stock-sheet'
import type {
  InventoryAtCost,
  SupplierEntries,
} from '#/modules/reports/types/supplier-stock'

const dollars = (cents: number) => cents / 100
const grey = { color: { argb: 'FF74686A' } }
const thin = { style: 'thin', color: { argb: 'FFD9CFE3' } } as const
const topRule = { top: { style: 'medium', color: { argb: plum } } } as const
const green = `FF${transferGreen}`
const tint = `FF${transferTint}`

/** Business, title, scope and generation lines. Returns the header row. */
function titleRows(sheet: Worksheet, title: string, meta: MonthlyExportMeta) {
  sheet.getCell('A1').value = meta.business
  sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: plum } }
  sheet.getCell('A2').value = title
  sheet.getCell('A2').font = { bold: true, size: 12 }
  sheet.getCell('A3').value = meta.scope
  sheet.getCell('A3').font = grey
  const by = meta.generatedBy ? ` · por ${meta.generatedBy}` : ''
  sheet.getCell('A4').value = `Generado ${meta.generatedAt}${by}`
  sheet.getCell('A4').font = { ...grey, size: 9 }
  return 5
}

function styleHeader(row: Row, columns: number, leftColumns: number) {
  for (let column = 1; column <= columns; column += 1) {
    const cell = row.getCell(column)
    cell.fill = fill(plum)
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.alignment = {
      vertical: 'middle',
      horizontal: column <= leftColumns ? 'left' : 'center',
      wrapText: true,
    }
  }
}

/** Banding and grid lines of a product row, blank cells included. */
function styleBody(row: Row, columns: number, index: number) {
  for (let column = 1; column <= columns; column += 1) {
    const cell = row.getCell(column)
    if (index % 2 === 1) cell.fill = fill(band)
    cell.border = { bottom: thin, right: thin }
  }
}

function boxesCell(row: Row, column: number) {
  const cell = row.getCell(column)
  cell.numFmt = boxesNumFmt(Number(cell.value ?? 0))
  cell.alignment = { horizontal: 'center' }
}

async function build(
  name: string,
  meta: MonthlyExportMeta,
  populate: (sheet: Worksheet) => void,
): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = meta.business
  populate(workbook.addWorksheet(name))
  return workbook.xlsx.writeBuffer()
}

function entriesWorksheet(
  sheet: Worksheet,
  report: SupplierEntries,
  meta: MonthlyExportMeta,
) {
  const lead = 4
  const columns = lead + report.deliveries.length + 1
  const header = titleRows(sheet, supplierEntriesTitle(report), meta)
  const head = sheet.getRow(header)
  head.values = supplierEntriesHead(report)
  // Two lines (day and order); "Traspaso de Arcelia" wraps to a third one and
  // the receiving warehouse, when shown, adds another.
  const hasTransfers = report.deliveries.some(({ kind }) => kind === 'transfer')
  head.height =
    34 + (hasTransfers ? 14 : 0) + (severalWarehouses(report) ? 14 : 0)
  styleHeader(head, columns, 2)
  sheet.columns = [
    { width: 14 },
    { width: 40 },
    { width: 11 },
    { width: 16 },
    ...report.deliveries.map(() => ({ width: 13 })),
    { width: 14 },
  ]
  sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: header }]
  // Transfers are told apart from the supplier's deliveries by their green.
  const transfers = report.deliveries.flatMap(({ kind }, index) =>
    kind === 'transfer' ? [lead + index + 1] : [],
  )
  for (const column of transfers) head.getCell(column).fill = fill(green)
  const tinted = (row: Row) => {
    for (const column of transfers) row.getCell(column).fill = fill(tint)
  }
  if (!report.rows.length) {
    sheet.addRow([noSupplierEntries])
    return
  }
  report.rows.forEach((item, index) => {
    const row = sheet.addRow([
      item.sku,
      item.name,
      item.boxFactor,
      item.openingBoxes,
      ...item.boxes.map((boxes) => boxes || null),
      item.totalBoxes,
    ])
    styleBody(row, columns, index)
    tinted(row)
    for (let column = 3; column <= columns; column += 1) boxesCell(row, column)
    row.getCell(lead).font = { bold: true }
    row.getCell(columns).font = { bold: true }
  })
  const total = sheet.addRow([
    '',
    entriesTotalLabel,
    null,
    report.totals.openingBoxes,
    ...report.deliveries.map(({ boxes }) => boxes),
    report.totals.totalBoxes,
  ])
  total.font = { bold: true }
  tinted(total)
  for (let column = 1; column <= columns; column += 1) {
    total.getCell(column).border = topRule
    if (column >= lead) boxesCell(total, column)
  }
}

function costWorksheet(
  sheet: Worksheet,
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) {
  const columns = 5
  const header = titleRows(sheet, inventoryAtCostTitle(report), meta)
  const head = sheet.getRow(header)
  head.values = [...inventoryAtCostHead]
  head.height = 34
  styleHeader(head, columns, 2)
  sheet.columns = [
    { width: 14 },
    { width: 52 },
    { width: 18 },
    { width: 16 },
    { width: 20 },
  ]
  sheet.views = [{ state: 'frozen', ySplit: header }]
  report.rows.forEach((item, index) => {
    const row = sheet.addRow([
      item.sku,
      item.name,
      dollars(item.costPerBoxCents),
      item.boxes,
      dollars(item.valueCents),
    ])
    styleBody(row, columns, index)
    row.getCell(3).numFmt = moneyFormat
    boxesCell(row, 4)
    row.getCell(5).numFmt = moneyFormat
  })
  if (!report.rows.length) {
    sheet.addRow([noInventory])
  } else {
    const total = sheet.addRow([
      '',
      'Total',
      null,
      report.totals.boxes,
      dollars(report.totals.valueCents),
    ])
    total.font = { bold: true }
    for (let column = 1; column <= columns; column += 1) {
      total.getCell(column).border = topRule
    }
    boxesCell(total, 4)
    total.getCell(5).numFmt = moneyFormat
  }
  sheet.addRow([])
  for (const line of summaryLines(report)) {
    const row = sheet.addRow([
      '',
      line.label,
      null,
      null,
      dollars(line.valueCents),
    ])
    row.getCell(5).numFmt = moneyFormat
    if (!line.strong) continue
    row.font = { bold: true }
    for (let column = 2; column <= columns; column += 1) {
      row.getCell(column).border = topRule
    }
  }
}

/** Bytes of the supplier deliveries workbook. */
export const buildSupplierEntriesXlsx = (
  report: SupplierEntries,
  meta: MonthlyExportMeta,
) =>
  build(supplierEntriesSheetName, meta, (sheet) =>
    entriesWorksheet(sheet, report, meta),
  )

/** Bytes of the inventory at supplier cost workbook. */
export const buildInventoryAtCostXlsx = (
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) =>
  build(inventoryAtCostSheetName, meta, (sheet) =>
    costWorksheet(sheet, report, meta),
  )

/** Saves "entradas-proveedor 01-11-2026 al 30-11-2026.xlsx". */
export async function downloadSupplierEntriesXlsx(
  report: SupplierEntries,
  meta: MonthlyExportMeta,
) {
  downloadBlob(
    new Blob([await buildSupplierEntriesXlsx(report, meta)], {
      type: xlsxType,
    }),
    supplierEntriesFilename(report, 'xlsx'),
  )
}

/** Saves "inventario-a-costo 30-11-2026.xlsx". */
export async function downloadInventoryAtCostXlsx(
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) {
  downloadBlob(
    new Blob([await buildInventoryAtCostXlsx(report, meta)], {
      type: xlsxType,
    }),
    inventoryAtCostFilename(report, 'xlsx'),
  )
}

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
import { longRangeLabel } from '#/modules/reports/lib/period'
import type {
  InventoryAtCost,
  SupplierEntries,
} from '#/modules/reports/types/supplier-stock'

const dollars = (cents: number) => cents / 100
const grey = { color: { argb: 'FF74686A' } }
const thin = { style: 'thin', color: { argb: 'FFD9CFE3' } } as const
const topRule = { top: { style: 'medium', color: { argb: plum } } } as const

/** "2026-11-02" as "02/11/2026". */
const slashed = (day: string) => day.split('-').reverse().join('/')
const dashed = (day: string) => day.split('-').reverse().join('-')
const dayLabel = (day: string) => longRangeLabel({ from: day, to: day })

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
  const header = titleRows(
    sheet,
    `Entradas de proveedor · ${longRangeLabel(report.range)}`,
    meta,
  )
  const head = sheet.getRow(header)
  // The warehouse only tells deliveries apart when there are several.
  const several =
    new Set(report.deliveries.map(({ warehouse }) => warehouse)).size > 1
  head.values = [
    'SKU',
    'PRODUCTO',
    'PIEZAS POR CAJA',
    `INVENTARIO AL ${slashed(report.openingDay)}`,
    ...report.deliveries.map(({ day, label, warehouse }) =>
      [slashed(day), label, several && warehouse].filter(Boolean).join('\n'),
    ),
    'TOTAL DE ENTRADAS',
  ]
  head.height = several ? 48 : 34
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
  if (!report.rows.length) {
    sheet.addRow(['No hay entradas ni inventario con estos filtros.'])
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
    for (let column = 3; column <= columns; column += 1) boxesCell(row, column)
    row.getCell(lead).font = { bold: true }
    row.getCell(columns).font = { bold: true }
  })
  const total = sheet.addRow([
    '',
    'Total de cajas',
    null,
    report.totals.openingBoxes,
    ...report.deliveries.map(({ boxes }) => boxes),
    report.totals.totalBoxes,
  ])
  total.font = { bold: true }
  for (let column = 1; column <= columns; column += 1) {
    total.getCell(column).border = topRule
    if (column >= lead) boxesCell(total, column)
  }
}

/** Label and value lines under the table: orders, other warehouses and totals. */
function summaryLines(report: InventoryAtCost) {
  const orders = report.pendingOrders.map(
    ({ code, warehouse, expectedOn, valueCents }) => ({
      label: `Pedido ${code} · ${warehouse}${expectedOn ? ` · para el ${dayLabel(expectedOn)}` : ''}`,
      valueCents,
      strong: false,
    }),
  )
  const warehouses = report.otherWarehouses.map(({ name, valueCents }) => ({
    label: `Valor del inventario de ${name}`,
    valueCents,
    strong: false,
  }))
  const lines = [...orders, ...warehouses]
  // Without a warehouse the lines already repeat the table: no subtotal.
  const subtotal =
    report.warehouse !== null && lines.length
      ? [
          {
            label: 'Total',
            valueCents: lines.reduce((sum, line) => sum + line.valueCents, 0),
            strong: true,
          },
        ]
      : []
  return [
    ...lines,
    ...subtotal,
    {
      label: report.pendingOrders.length
        ? 'Valor total del inventario (con pedidos)'
        : 'Valor total del inventario',
      valueCents: report.grandTotalCents,
      strong: true,
    },
  ]
}

function costWorksheet(
  sheet: Worksheet,
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) {
  const columns = 5
  const header = titleRows(
    sheet,
    `Inventario a costo de proveedor · ${report.warehouse ?? 'Todos los almacenes'} · ${dayLabel(report.day)}`,
    meta,
  )
  const head = sheet.getRow(header)
  head.values = [
    'SKU',
    'PRODUCTO',
    'PRECIO DE COMPRA POR CAJA',
    'DISPONIBLE EN CAJAS',
    'DISPONIBLE $',
  ]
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
    sheet.addRow(['No hay inventario con estos filtros.'])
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
  build('Entradas de proveedor', meta, (sheet) =>
    entriesWorksheet(sheet, report, meta),
  )

/** Bytes of the inventory at supplier cost workbook. */
export const buildInventoryAtCostXlsx = (
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) =>
  build('Inventario a costo', meta, (sheet) =>
    costWorksheet(sheet, report, meta),
  )

/** Saves "entradas-proveedor 01-11-2026 al 30-11-2026.xlsx". */
export async function downloadSupplierEntriesXlsx(
  report: SupplierEntries,
  meta: MonthlyExportMeta,
) {
  const { from, to } = report.range
  const days = from === to ? dashed(to) : `${dashed(from)} al ${dashed(to)}`
  downloadBlob(
    new Blob([await buildSupplierEntriesXlsx(report, meta)], {
      type: xlsxType,
    }),
    `entradas-proveedor ${days}.xlsx`,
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
    `inventario-a-costo ${dashed(report.day)}.xlsx`,
  )
}

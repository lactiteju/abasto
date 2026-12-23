import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import {
  boxesLabel,
  moneyLabel,
} from '#/modules/reports/lib/monthly-results-sheet'
import {
  band,
  createPdf,
  drawFooter,
  drawHeading,
  headStyles,
  ink,
  margin,
  plum,
  tableMargin,
} from '#/modules/reports/lib/pdf-document'
import { pdfText } from '#/modules/reports/lib/pdf-render'
import {
  entriesTotalLabel,
  inventoryAtCostFilename,
  inventoryAtCostHead,
  inventoryAtCostTitle,
  noInventory,
  noSupplierEntries,
  summaryLines,
  supplierEntriesFilename,
  supplierEntriesHead,
  supplierEntriesTitle,
  transferGreen,
  transferTint,
} from '#/modules/reports/lib/supplier-stock-sheet'
import type {
  InventoryAtCost,
  SupplierEntries,
} from '#/modules/reports/types/supplier-stock'

const styles = {
  font: 'helvetica',
  textColor: ink,
  cellPadding: 2,
} as const
const topRule = { lineColor: plum, lineWidth: { top: 1 } }

/** `pdfText` drops line breaks, which a delivery header needs. */
const pdfLines = (text: string) => text.split('\n').map(pdfText).join('\n')

/** Columns before the deliveries: SKU, product, pieces and opening stock. */
const lead = 4
/** Delivery columns keep this width; more of them take more pages. */
const deliveryWidth = 36

/**
 * What entered in the range, as in the Excel. Columns that do not fit one page
 * go on the next ones, with the SKU and product repeated.
 */
export async function buildSupplierEntriesPdf(
  report: SupplierEntries,
  meta: MonthlyExportMeta,
) {
  const { doc, autoTable } = await createPdf()
  const startY = drawHeading(doc, meta, supplierEntriesTitle(report))
  if (!report.rows.length) {
    doc.setFontSize(9).setTextColor(ink)
    doc.text(pdfText(noSupplierEntries), margin, startY + 12)
    drawFooter(doc, meta)
    return doc
  }
  const total = lead + report.deliveries.length
  const transfer = (column: number) =>
    report.deliveries[column - lead]?.kind === 'transfer'
  autoTable(doc, {
    startY,
    margin: tableMargin,
    head: [supplierEntriesHead(report).map(pdfLines)],
    body: report.rows.map((row) =>
      [
        row.sku,
        row.name,
        String(row.boxFactor),
        boxesLabel(row.openingBoxes),
        ...row.boxes.map((boxes) => (boxes ? boxesLabel(boxes) : '')),
        boxesLabel(row.totalBoxes),
      ].map(pdfText),
    ),
    foot: [
      [
        '',
        entriesTotalLabel,
        '',
        boxesLabel(report.totals.openingBoxes),
        ...report.deliveries.map(({ boxes }) => boxesLabel(boxes)),
        boxesLabel(report.totals.totalBoxes),
      ].map(pdfText),
    ],
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      ...styles,
      fontSize: 6.5,
      cellPadding: { top: 2, bottom: 2, left: 1.5, right: 1.5 },
      lineColor: '#d9cfe3',
      lineWidth: 0.25,
    },
    headStyles: { ...headStyles, halign: 'center', valign: 'middle' },
    footStyles: {
      fillColor: '#ffffff',
      textColor: ink,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: { halign: 'center' },
    columnStyles: {
      0: { cellWidth: 44, halign: 'left' },
      1: {
        cellWidth: 128,
        halign: 'left',
        // Long names wrap short of the grid line.
        cellPadding: { top: 2, bottom: 2, left: 3, right: 3 },
      },
      2: { cellWidth: 34 },
      // "INVENTARIO" and "ENTRADAS" do not fit a delivery column.
      3: { cellWidth: 46, fontStyle: 'bold' },
      ...Object.fromEntries(
        report.deliveries.map((_, index) => [
          lead + index,
          { cellWidth: deliveryWidth },
        ]),
      ),
      [total]: { cellWidth: 44, fontStyle: 'bold' },
    },
    horizontalPageBreak: true,
    horizontalPageBreakRepeat: [0, 1],
    didParseCell: ({ cell, row, section, column }) => {
      if (section !== 'head' && column.index === 1) cell.styles.halign = 'left'
      if (transfer(column.index)) {
        cell.styles.fillColor =
          section === 'head' ? `#${transferGreen}` : `#${transferTint}`
      } else if (section === 'body' && row.index % 2 === 1) {
        cell.styles.fillColor = band
      }
    },
  })
  drawFooter(doc, meta)
  return doc
}

/** The stock at supplier cost and its summary lines, as in the Excel. */
export async function buildInventoryAtCostPdf(
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) {
  const { doc, autoTable } = await createPdf()
  const startY = drawHeading(doc, meta, inventoryAtCostTitle(report))
  const columnStyles = {
    0: { cellWidth: 70 },
    1: { cellWidth: 336 },
    2: { cellWidth: 120, halign: 'right' },
    3: { cellWidth: 100, halign: 'center' },
    4: { cellWidth: 110, halign: 'right' },
  } as const
  autoTable(doc, {
    startY,
    margin: tableMargin,
    head: [inventoryAtCostHead.map(pdfText)],
    body: report.rows.length
      ? report.rows.map((row) =>
          [
            row.sku,
            row.name,
            moneyLabel(row.costPerBoxCents),
            boxesLabel(row.boxes),
            moneyLabel(row.valueCents),
          ].map(pdfText),
        )
      : [[{ content: pdfText(noInventory), colSpan: 5 }]],
    foot: report.rows.length
      ? [
          [
            '',
            'Total',
            '',
            boxesLabel(report.totals.boxes),
            moneyLabel(report.totals.valueCents),
          ].map(pdfText),
        ]
      : undefined,
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
    theme: 'plain',
    styles: { ...styles, fontSize: 8 },
    headStyles,
    footStyles: { fontStyle: 'bold', ...topRule },
    columnStyles,
    didParseCell: ({ cell, row, section, column }) => {
      if (section !== 'body') {
        if (column.index === 2 || column.index === 4) {
          cell.styles.halign = 'right'
        }
        if (column.index === 3) cell.styles.halign = 'center'
      } else if (row.index % 2 === 1) {
        cell.styles.fillColor = band
      }
    },
  })
  const lines = summaryLines(report)
  autoTable(doc, {
    startY:
      (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 14,
    margin: tableMargin,
    body: lines.map((line) =>
      ['', line.label, moneyLabel(line.valueCents)].map(pdfText),
    ),
    theme: 'plain',
    styles: { ...styles, fontSize: 8 },
    columnStyles: {
      0: columnStyles[0],
      1: { cellWidth: 556 },
      2: columnStyles[4],
    },
    didParseCell: ({ cell, row, column }) => {
      if (!lines[row.index].strong) return
      cell.styles.fontStyle = 'bold'
      if (column.index > 0) Object.assign(cell.styles, topRule)
    },
  })
  drawFooter(doc, meta)
  return doc
}

/** Saves "entradas-proveedor 01-11-2026 al 30-11-2026.pdf". */
export async function downloadSupplierEntriesPdf(
  report: SupplierEntries,
  meta: MonthlyExportMeta,
) {
  const doc = await buildSupplierEntriesPdf(report, meta)
  doc.save(supplierEntriesFilename(report, 'pdf'))
}

/** Saves "inventario-a-costo 30-11-2026.pdf". */
export async function downloadInventoryAtCostPdf(
  report: InventoryAtCost,
  meta: MonthlyExportMeta,
) {
  const doc = await buildInventoryAtCostPdf(report, meta)
  doc.save(inventoryAtCostFilename(report, 'pdf'))
}

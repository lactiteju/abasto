import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import {
  boxesFilename,
  boxesLabel,
  boxesSheetName,
  buildBoxesSheet,
  buildDailySheet,
  dailyFilename,
  dailyRowCells,
  dailySheetName,
  moneyLabel,
  monthTitle,
  noSalesMark,
} from '#/modules/reports/lib/monthly-results-sheet'
import {
  band,
  createPdf,
  drawFooter,
  drawHeading,
  headStyles,
  ink,
  plum,
  tableMargin,
} from '#/modules/reports/lib/pdf-document'
import { pdfText } from '#/modules/reports/lib/pdf-render'
import type { MonthlyResults } from '#/modules/reports/types/monthly-results'

const weekFill = '#f1eaf6'

type Cells = Array<string>

/** Daily sale and margin of the month, week by week. */
export async function buildDailySalesPdf(
  results: MonthlyResults,
  meta: MonthlyExportMeta,
) {
  const { doc, autoTable } = await createPdf()
  const daily = buildDailySheet(results)
  const dailyRows: Array<Cells> = daily.rows.map(dailyRowCells)
  autoTable(doc, {
    startY: drawHeading(
      doc,
      meta,
      `${monthTitle(results.month)} · ${dailySheetName}`,
    ),
    margin: tableMargin,
    tableWidth: 500,
    head: [[...daily.columns].map(pdfText)],
    body: dailyRows.map((row) => row.map(pdfText)),
    foot: [
      [
        daily.total.label,
        moneyLabel(daily.total.revenueCents),
        moneyLabel(daily.total.marginCents),
        boxesLabel(daily.total.boxes),
      ].map(pdfText),
    ],
    showFoot: 'lastPage',
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: ink,
      cellPadding: 1.8,
    },
    headStyles,
    footStyles: {
      fontStyle: 'bold',
      lineColor: plum,
      lineWidth: { top: 1 },
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
    didParseCell: ({ cell, row, section, column }) => {
      if (section === 'head' && column.index > 0) cell.styles.halign = 'right'
      if (section === 'foot' && column.index > 0) cell.styles.halign = 'right'
      if (section !== 'body') return
      if (daily.rows[row.index].kind === 'week') {
        cell.styles.fontStyle = 'bold'
        cell.styles.fillColor = weekFill
      } else if (row.index % 2 === 1) {
        cell.styles.fillColor = band
      }
    },
  })

  drawFooter(doc, meta)
  return doc
}

/**
 * Product by day grid of the month. It uses a small font so every day column
 * fits one page width.
 */
export async function buildBoxesPdf(
  results: MonthlyResults,
  meta: MonthlyExportMeta,
) {
  const { doc, autoTable } = await createPdf()
  const boxes = buildBoxesSheet(results)
  const days = boxes.dayHeaders.length
  const matrixHead: Cells = [
    boxes.skuHeader,
    boxes.productHeader,
    ...boxes.dayHeaders,
    ...boxes.totalHeaders,
  ]
  const matrixBody: Array<Cells> = boxes.rows.map((row) => [
    row.sku,
    row.name,
    ...row.boxesByDay.map((value) => (value === null ? '' : boxesLabel(value))),
    boxesLabel(row.boxes),
    row.marginPerBoxCents === null
      ? noSalesMark
      : moneyLabel(row.marginPerBoxCents),
    moneyLabel(row.marginCents),
  ])
  const dayStyles = Object.fromEntries(
    Array.from({ length: days }, (_, column) => [
      column + 2,
      {
        halign: 'center' as const,
        cellWidth: 'auto' as const,
        // Day cells are narrow: side padding would hide "28.5" behind "…".
        cellPadding: { top: 2, bottom: 2, left: 0.5, right: 0.5 },
      },
    ]),
  )
  autoTable(doc, {
    startY: drawHeading(
      doc,
      meta,
      `${monthTitle(results.month)} · ${boxesSheetName}`,
    ),
    margin: tableMargin,
    head: [matrixHead.map(pdfText)],
    body: matrixBody.map((row) => row.map(pdfText)),
    foot: [
      [
        '',
        'Total cajas vendidas',
        ...boxes.dayTotals.map((total, column) =>
          boxes.futureDays[column]
            ? ''
            : total === 0
              ? noSalesMark
              : boxesLabel(total),
        ),
        boxesLabel(boxes.totalBoxes),
        '',
        '',
      ].map(pdfText),
      [
        '',
        'Total de ganancia',
        ...Array<string>(days + 2).fill(''),
        moneyLabel(boxes.totalMarginCents),
      ].map(pdfText),
    ],
    showFoot: 'lastPage',
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 6.5,
      textColor: ink,
      cellPadding: 2,
      overflow: 'ellipsize',
    },
    headStyles: { ...headStyles, overflow: 'linebreak' },
    footStyles: { fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 36 },
      // Long product names wrap instead of losing their size ("… 250 ml").
      1: { cellWidth: 112, overflow: 'linebreak' },
      ...dayStyles,
      [days + 2]: { halign: 'center', cellWidth: 40, fontStyle: 'bold' },
      [days + 3]: { halign: 'right', cellWidth: 52 },
      [days + 4]: { halign: 'right', cellWidth: 60 },
    },
    didParseCell: ({ cell, row, section, column }) => {
      if (section === 'head' && column.index > 1) {
        cell.styles.halign = column.index <= days + 2 ? 'center' : 'right'
      }
      if (section === 'foot') {
        cell.styles.halign =
          column.index <= 1
            ? 'left'
            : column.index <= days + 2
              ? 'center'
              : 'right'
        if (row.index === 0) {
          cell.styles.lineColor = plum
          cell.styles.lineWidth = { top: 1 }
        }
      }
      if (section === 'body' && row.index % 2 === 1) {
        cell.styles.fillColor = band
      }
    },
  })

  drawFooter(doc, meta)
  return doc
}

/** Saves "ventas-diarias-YYYY-MM.pdf". */
export async function downloadDailySalesPdf(
  results: MonthlyResults,
  meta: MonthlyExportMeta,
) {
  const doc = await buildDailySalesPdf(results, meta)
  doc.save(dailyFilename(results, 'pdf'))
}

/** Saves "cajas-por-producto-YYYY-MM.pdf". */
export async function downloadBoxesPdf(
  results: MonthlyResults,
  meta: MonthlyExportMeta,
) {
  const doc = await buildBoxesPdf(results, meta)
  doc.save(boxesFilename(results, 'pdf'))
}

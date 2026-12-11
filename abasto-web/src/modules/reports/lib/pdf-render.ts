import type { PdfDocument } from '#/modules/reports/lib/pdf-report'

const fullMargin = 48
const compactMargin = 36
const ink = '#2a1d33'
const muted = '#74686a'
const rule = '#ede3d6'
const headFill = '#f6efe6'

/**
 * The built-in PDF fonts only cover Latin-1: typographic marks become their
 * plain form and anything else outside it (emoji, symbols) is dropped.
 */
export const pdfText = (text: string) =>
  text
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019\u201a]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\u0020-\u00ff]/gu, '')
    .replace(/ {2,}/g, ' ')
    .trim()

const numeric = /^[-+$\d]/

type PdfJsDoc = import('jspdf').jsPDF
type AutoTable = typeof import('jspdf-autotable').default

/** `onePage` shrinks heading, rows and type until the whole document fits one sheet. */
export type PdfRenderOptions = { onePage?: boolean }

/** Draws the report at `scale` (1 = normal); returns the pages it took. */
function drawReport(
  doc: PdfJsDoc,
  autoTable: AutoTable,
  report: PdfDocument,
  compact: boolean,
  scale: number,
) {
  const margin = compact ? compactMargin : fullMargin
  const k = compact ? scale : 1
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()

  doc.setFont('helvetica', 'bold').setFontSize((compact ? 13 : 16) * k)
  doc.setTextColor(ink)
  doc.text(pdfText(report.heading), margin, margin + 8 * k)
  doc.setFont('helvetica', 'normal').setFontSize((compact ? 8 : 9) * k)
  doc.setTextColor(muted)
  let y = margin + (compact ? 20 : 26) * k
  for (const line of report.lines) {
    doc.text(pdfText(line), margin, y)
    y += (compact ? 11 : 13) * k
  }
  doc.setDrawColor(rule).line(margin, y, width - margin, y)
  y += (compact ? 14 : 22) * k

  for (const section of report.sections) {
    // Keep a title with at least the start of its table.
    if (y > height - margin - 70) {
      doc.addPage()
      y = margin + 8
    }
    doc.setFont('helvetica', 'bold').setFontSize((compact ? 10 : 11) * k)
    doc.setTextColor(ink)
    doc.text(pdfText(section.title), margin, y)
    y += 8 * k
    if (section.rows.length === 0) {
      doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(muted)
      doc.text(pdfText(section.empty ?? 'Sin datos.'), margin, y + 8)
      y += 30
      continue
    }
    const rows = section.rows.map((row) => row.map(pdfText))
    const aligns = rows[0].map((_, column) =>
      column > 0 &&
      rows.every((row) => !row[column] || numeric.test(row[column]))
        ? ('right' as const)
        : ('left' as const),
    )
    const dividers = new Set(section.dividerBefore ?? [])
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, bottom: margin + 16 },
      head: section.head ? [section.head.map(pdfText)] : undefined,
      body: rows,
      foot: section.foot ? [section.foot.map(pdfText)] : undefined,
      showFoot: 'lastPage',
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 9 * k,
        textColor: ink,
        cellPadding: (compact ? 3 : 4) * k,
        lineColor: rule,
        lineWidth: { bottom: 0.5 },
        minCellHeight: (section.minRowHeight ?? 0) * k,
      },
      headStyles: { fillColor: headFill, textColor: muted, fontStyle: 'bold' },
      footStyles: { fontStyle: 'bold' },
      // Headings and totals follow the alignment of their column.
      didParseCell: ({ cell, column }) => {
        cell.styles.halign = aligns[column.index]
      },
      // Heavier line above the first row of each group.
      didDrawCell: ({ cell, row, section: part }) => {
        if (part !== 'body' || !dividers.has(row.index)) return
        doc.setDrawColor(ink).setLineWidth(1.1 * k)
        doc.line(cell.x, cell.y, cell.x + cell.width, cell.y)
      },
    })
    y =
      (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 12
    if (section.note) {
      doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted)
      const lines = doc.splitTextToSize(
        pdfText(section.note),
        width - margin * 2,
      ) as Array<string>
      doc.text(lines, margin, y)
      y += lines.length * 10
    }
    y += (compact ? 8 : 14) * k
  }

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted)
    doc.text(pdfText(report.footer), margin, height - margin + 14)
    doc.text(
      `Página ${page} de ${pages}`,
      width - margin,
      height - margin + 14,
      {
        align: 'right',
      },
    )
  }
  return pages
}

/** Draws the report as a letter-size PDF; with `onePage` it is shrunk until it fits one sheet. */
export async function renderPdfReport(
  report: PdfDocument,
  { onePage = false }: PdfRenderOptions = {},
): Promise<PdfJsDoc> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const create = () => new jsPDF({ unit: 'pt', format: 'letter' })
  let scale = 1
  if (onePage) {
    for (; scale > 0.45; scale -= 0.05) {
      if (drawReport(create(), autoTable, report, true, scale) === 1) break
    }
  }
  const doc = create()
  drawReport(doc, autoTable, report, onePage, scale)
  return doc
}

/**
 * Draws the report as a letter-size PDF of plain tables and saves it. The PDF
 * libraries load here, on the first download, not with the page.
 */
export async function downloadPdfReport(
  report: PdfDocument & PdfRenderOptions,
) {
  const doc = await renderPdfReport(report, { onePage: report.onePage })
  doc.save(report.filename)
}

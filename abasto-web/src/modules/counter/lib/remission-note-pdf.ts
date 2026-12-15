import type { jsPDF } from 'jspdf'
import type autoTableFn from 'jspdf-autotable'
import { pdfText } from '#/modules/reports/lib/pdf-render'
import type { RemissionNote } from '#/modules/counter/lib/remission-note'

const ink = '#2a1d33'
const muted = '#74686a'
const rule = '#ede3d6'
const headFill = '#f6efe6'
const paid = '#2f7d4f'

type Doc = jsPDF
type AutoTable = typeof autoTableFn

/** Spacing of one copy: a full letter page, half of one, or a narrow column. */
type Layout = {
  margin: number
  titleSize: number
  qtyWidth: number
  /** SKU as its own column; when false it is printed before the article. */
  skuColumn: boolean
  skuWidth: number
  moneyWidth: number
  bodySize: number
  cellPadding: number
  /** Room between the total and the PAGADO stamp. */
  stampGap: number
  /** Signature under the stamp (full) or beside it (half). */
  signatureBeside: boolean
  /** Folio/fecha/cliente/almacén in one column, or two side by side. */
  infoColumns: 1 | 2
}

const fullPage: Layout = {
  margin: 48,
  titleSize: 16,
  qtyWidth: 56,
  skuColumn: true,
  skuWidth: 70,
  moneyWidth: 80,
  bodySize: 9,
  cellPadding: 4,
  stampGap: 30,
  signatureBeside: false,
  infoColumns: 1,
}

const halfPage: Layout = {
  margin: 30,
  titleSize: 16,
  qtyWidth: 50,
  skuColumn: true,
  skuWidth: 62,
  moneyWidth: 76,
  bodySize: 8.5,
  cellPadding: 3,
  stampGap: 26,
  signatureBeside: true,
  infoColumns: 2,
}

/** One copy per column of a landscape sheet, for notes too long for half a page. */
const sideColumn: Layout = {
  margin: 24,
  titleSize: 12,
  qtyWidth: 30,
  skuColumn: false,
  skuWidth: 0,
  moneyWidth: 60,
  bodySize: 7.5,
  cellPadding: 2,
  stampGap: 24,
  signatureBeside: true,
  infoColumns: 1,
}

/** Same column, squeezed for the longest notes. */
const sideColumnTight: Layout = {
  ...sideColumn,
  bodySize: 6.5,
  cellPadding: 1.2,
}

/** Where a copy is drawn on the page. */
type Region = { left: number; top: number; width: number }

/** Draws one copy from `top`; returns the lowest y it used. */
function drawCopy(
  doc: Doc,
  autoTable: AutoTable,
  note: RemissionNote,
  copy: string,
  { left, top, width: regionWidth }: Region,
  {
    margin,
    titleSize,
    qtyWidth,
    skuColumn,
    skuWidth,
    moneyWidth,
    bodySize,
    cellPadding,
    stampGap,
    signatureBeside,
    infoColumns,
  }: Layout,
) {
  // Content edges of this copy inside its region.
  const x0 = left + margin
  const x1 = left + regionWidth - margin
  const signatureWidth = Math.min(190, (x1 - x0 - 20) / 2)
  doc.setLineWidth(0.5)
  doc.setFont('helvetica', 'bold').setFontSize(titleSize).setTextColor(ink)
  doc.text(pdfText(note.business), x0, top + margin + 8)
  doc.setFontSize(titleSize - 3)
  doc.text(pdfText(note.title), x1, top + margin + 8, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(muted)
  doc.text(copy, x1, top + margin + 22, { align: 'right' })

  let y = top + margin + 40
  doc.setTextColor(ink)
  const info = [
    ['Folio', note.folio],
    ['Fecha', note.date],
    [note.partyLabel ?? 'Cliente', note.customer],
    ['Almacén', note.warehouse],
  ]
  const perColumn = Math.ceil(info.length / infoColumns)
  const columnWidth = (x1 - x0) / infoColumns
  for (const [index, [label, value]] of info.entries()) {
    const x = x0 + Math.floor(index / perColumn) * columnWidth
    const rowY = y + (index % perColumn) * 14
    doc.setFont('helvetica', 'bold').text(`${label}:`, x, rowY)
    doc.setFont('helvetica', 'normal').text(pdfText(value), x + 62, rowY)
  }
  y += perColumn * 14
  doc.setDrawColor(rule).line(x0, y, x1, y)

  // A narrow copy has no room for a SKU column: print it before the name.
  const hasSku = note.head[1] === 'SKU'
  const merge = hasSku && !skuColumn
  const head = merge ? [note.head[0], ...note.head.slice(2)] : note.head
  const rows = merge
    ? note.rows.map(([qty, sku, article, ...rest]) => [
        qty,
        sku ? `${sku} · ${article}` : article,
        ...rest,
      ])
    : note.rows
  const moneyFrom = head.length - 2
  const money = { halign: 'right', cellWidth: moneyWidth } as const

  autoTable(doc, {
    startY: y + 10,
    margin: {
      left: x0,
      right: doc.internal.pageSize.getWidth() - x1,
      bottom: margin,
    },
    // Never break a copy across pages: overflow is measured instead.
    pageBreak: 'avoid',
    head: [head.map(pdfText)],
    body: rows.map((row) => row.map(pdfText)),
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: bodySize,
      textColor: ink,
      cellPadding,
      lineColor: rule,
      lineWidth: { bottom: 0.5 },
    },
    headStyles: { fillColor: headFill, textColor: muted, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: qtyWidth },
      ...(hasSku && skuColumn ? { 1: { cellWidth: skuWidth } } : {}),
      [moneyFrom]: money,
      [moneyFrom + 1]: money,
    },
    didParseCell: ({ cell, column, section }) => {
      if (section === 'head' && column.index >= moneyFrom) {
        cell.styles.halign = 'right'
      }
    },
  })
  y =
    (doc as Doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY +
    18

  // Box / piece counts sit on the left, level with the total.
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(ink)
  for (const [index, count] of (note.counts ?? []).entries()) {
    doc.text(pdfText(count), x0, y + index * 14)
  }
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(ink)
  doc.text(`${note.totalLabel}  ${pdfText(note.total)}`, x1, y, {
    align: 'right',
  })
  for (const [label, amount] of note.extraTotals ?? []) {
    y += 14
    doc.setFont('helvetica', 'normal').setFontSize(10)
    doc.text(`${pdfText(label)}  ${pdfText(amount)}`, x1, y, {
      align: 'right',
    })
  }
  // Signature line(s) with room to sign; PAGADO sits on «Recibí de
  // conformidad», right under the total, where the sheet is stamped.
  y += stampGap + (signatureBeside ? 14 : 70)
  doc.setDrawColor(ink).setLineWidth(0.5)
  if (note.counterSignature) {
    doc.line(x0, y, x0 + signatureWidth, y)
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(muted)
    doc.text(pdfText(note.counterSignature), x0 + signatureWidth / 2, y + 12, {
      align: 'center',
    })
  }
  doc.line(x1 - signatureWidth, y, x1, y)
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(muted)
  doc.text(pdfText(note.signature), x1 - signatureWidth / 2, y + 12, {
    align: 'center',
  })
  if (note.paidMark) {
    doc.setFont('helvetica', 'bold').setFontSize(22).setTextColor(paid)
    const markWidth = doc.getTextWidth(note.paidMark)
    const markX = x1 - signatureWidth / 2 - markWidth / 2
    const markY = y - 8
    doc.text(note.paidMark, markX, markY)
    doc.setDrawColor(paid).setLineWidth(1.5)
    doc.rect(markX - 8, markY - 24, markWidth + 16, 34)
    doc.setLineWidth(0.5)
  }
  return y + 12
}

/**
 * The note twice, «Original» for the bosses and «Copia» for the seller, always
 * on one letter sheet when it fits: top and bottom halves for short notes, two
 * columns of a landscape sheet (tighter if needed) for long ones; only a note
 * too long for that takes one full page per copy. Libraries load on first use.
 */
export async function renderRemissionNote(note: RemissionNote): Promise<Doc> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const create = (orientation: 'portrait' | 'landscape' = 'portrait') =>
    new jsPDF({ unit: 'pt', format: 'letter', orientation })

  // Measure on a scratch document: jsPDF cannot undo drawing.
  const fitsIn = (
    orientation: 'portrait' | 'landscape',
    region: Region,
    limit: number,
    layout: Layout,
  ) => {
    const scratch = create(orientation)
    const bottom = drawCopy(
      scratch,
      autoTable,
      note,
      'Original',
      region,
      layout,
    )
    return (
      scratch.getNumberOfPages() === 1 && bottom <= limit - layout.margin / 2
    )
  }

  const portrait = create()
  const width = portrait.internal.pageSize.getWidth()
  const height = portrait.internal.pageSize.getHeight()
  const half = height / 2

  if (fitsIn('portrait', { left: 0, top: 0, width }, half, halfPage)) {
    drawCopy(
      portrait,
      autoTable,
      note,
      'Original',
      { left: 0, top: 0, width },
      halfPage,
    )
    cutLine(
      portrait,
      halfPage.margin / 2,
      half,
      width - halfPage.margin / 2,
      half,
    )
    drawCopy(
      portrait,
      autoTable,
      note,
      'Copia',
      { left: 0, top: half, width },
      halfPage,
    )
    return portrait
  }

  // Landscape: the long side (`height` of portrait) is now the width.
  const column = height / 2
  for (const layout of [sideColumn, sideColumnTight]) {
    if (
      !fitsIn('landscape', { left: 0, top: 0, width: column }, width, layout)
    ) {
      continue
    }
    const doc = create('landscape')
    drawCopy(
      doc,
      autoTable,
      note,
      'Original',
      { left: 0, top: 0, width: column },
      layout,
    )
    cutLine(doc, column, layout.margin / 2, column, width - layout.margin / 2)
    drawCopy(
      doc,
      autoTable,
      note,
      'Copia',
      { left: column, top: 0, width: column },
      layout,
    )
    return doc
  }

  ;['Original', 'Copia'].forEach((copy, index) => {
    if (index > 0) portrait.addPage()
    drawCopy(
      portrait,
      autoTable,
      note,
      copy,
      { left: 0, top: 0, width },
      fullPage,
    )
  })
  return portrait
}

/** Dashed line where the sheet is cut between the two copies. */
function cutLine(doc: Doc, x1: number, y1: number, x2: number, y2: number) {
  doc.setDrawColor(muted).setLineWidth(0.5).setLineDashPattern([4, 4], 0)
  doc.line(x1, y1, x2, y2)
  doc.setLineDashPattern([], 0)
}

/** Downloads the note as a PDF. */
export async function downloadRemissionNote(note: RemissionNote) {
  ;(await renderRemissionNote(note)).save(note.filename)
}

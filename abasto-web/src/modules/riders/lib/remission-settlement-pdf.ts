import type { jsPDF } from 'jspdf'
import type autoTableFn from 'jspdf-autotable'

import { pdfText } from '#/modules/reports/lib/pdf-render'
import type { SettlementNote } from '#/modules/riders/lib/settlement-note'

const ink = '#2a1d33'
const muted = '#74686a'
const rule = '#ede3d6'
const headFill = '#f6efe6'
const paid = '#2f7d4f'
const margin = 30

type AutoTable = typeof autoTableFn

/** Draws one copy in the half that starts at `top`; returns the lowest y used. */
function drawCopy(
  doc: jsPDF,
  autoTable: AutoTable,
  note: SettlementNote,
  copy: string,
  top: number,
  scale: number,
) {
  const width = doc.internal.pageSize.getWidth()
  doc.setLineWidth(0.5)
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(ink)
  doc.text(pdfText(note.business), margin, top + margin)
  doc.setFontSize(11)
  doc.text(pdfText(note.title), width - margin, top + margin, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted)
  doc.text(copy, width - margin, top + margin + 11, { align: 'right' })

  doc.setFontSize(8).setTextColor(ink)
  const info = [
    ['Folio', note.folio],
    ['Fecha', note.date],
    ['Repartidor', note.rider],
    ['Almacén', note.warehouse],
  ]
  const column = (width - 2 * margin) / 2
  for (const [index, [label, value]] of info.entries()) {
    const x = margin + (index % 2) * column
    const y = top + margin + 24 + Math.floor(index / 2) * 11
    doc.setFont('helvetica', 'bold').text(`${label}:`, x, y)
    doc.setFont('helvetica', 'normal').text(pdfText(value), x + 50, y)
  }
  const line = top + margin + 24 + 11 + 3
  doc.setDrawColor(rule).line(margin, line, width - margin, line)

  const num = { halign: 'center' as const, cellWidth: 38 }
  const price = { halign: 'right' as const, cellWidth: 62 }
  autoTable(doc, {
    startY: line + 4,
    margin: { left: margin, right: margin, bottom: 0 },
    // Overflow is measured by the caller, never broken across pages.
    pageBreak: 'avoid',
    head: [note.head.map(pdfText)],
    body: note.rows.map((row) => [
      pdfText(row.product),
      String(row.boxes || ''),
      String(row.pieces || ''),
      pdfText(row.boxPrice),
      pdfText(row.piecePrice),
      pdfText(row.amount),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8 * scale,
      textColor: ink,
      cellPadding: 2 * scale,
      lineColor: rule,
      lineWidth: 0.5,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: headFill,
      textColor: muted,
      fontStyle: 'bold',
      fontSize: 6.5 * scale,
      halign: 'center',
    },
    columnStyles: {
      1: num,
      2: num,
      3: price,
      4: price,
      5: { ...price, cellWidth: 68 },
    },
  })
  const stamp = Math.max(9, 16 * scale)
  let y =
    (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY +
    stamp +
    8 * scale

  const size = Math.max(7, 11 * scale)
  doc.setFont('helvetica', 'bold').setFontSize(size).setTextColor(ink)
  doc.text(`${note.totalLabel}  ${pdfText(note.total)}`, width - margin, y, {
    align: 'right',
  })
  doc.setFontSize(stamp).setTextColor(paid).setDrawColor(paid).setLineWidth(1)
  doc.text(note.paidMark, margin + 6, y + 1)
  doc.rect(
    margin,
    y - stamp + 1,
    doc.getTextWidth(note.paidMark) + 12,
    stamp + 6,
  )
  doc.setLineWidth(0.5)
  for (const [label, amount] of note.extraTotals) {
    y += 9 * scale + 3
    doc.setFont('helvetica', 'normal').setFontSize(Math.max(6, 8.5 * scale))
    doc.setTextColor(ink)
    doc.text(`${pdfText(label)}  ${pdfText(amount)}`, width - margin, y, {
      align: 'right',
    })
  }
  y += 20 * scale + 4
  doc.setDrawColor(ink).line(width - margin - 170, y, width - margin, y)
  doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(muted)
  doc.text(pdfText(note.signature), width - margin - 85, y + 9, {
    align: 'center',
  })
  return y + 10
}

/**
 * The note twice on one portrait letter sheet: «Original» in the top half,
 * «Copia» in the bottom half, a dotted cut line between. Each half shrinks
 * until its table fits. Libraries load on first use.
 */
export async function renderSettlementNote(
  note: SettlementNote,
): Promise<jsPDF> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const create = () => new jsPDF({ unit: 'pt', format: 'letter' })
  const half = create().internal.pageSize.getHeight() / 2
  let scale = 1
  for (; scale > 0.2; scale -= 0.05) {
    const scratch = create()
    const bottom = drawCopy(scratch, autoTable, note, 'Original', 0, scale)
    if (scratch.getNumberOfPages() === 1 && bottom <= half - 6) break
  }
  const doc = create()
  const width = doc.internal.pageSize.getWidth()
  drawCopy(doc, autoTable, note, 'Original', 0, scale)
  doc.setDrawColor(muted).setLineWidth(0.5).setLineDashPattern([4, 4], 0)
  doc.line(margin / 2, half, width - margin / 2, half)
  doc.setLineDashPattern([], 0)
  drawCopy(doc, autoTable, note, 'Copia', half, scale)
  return doc
}

/** Downloads the settlement note as a one-sheet PDF. */
export async function downloadSettlementNote(note: SettlementNote) {
  ;(await renderSettlementNote(note)).save(note.filename)
}

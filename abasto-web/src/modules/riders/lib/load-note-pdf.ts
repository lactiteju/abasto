import type { jsPDF } from 'jspdf'
import type autoTableFn from 'jspdf-autotable'

import type { LoadNote } from '#/modules/riders/lib/load-note'
import { pdfText } from '#/modules/reports/lib/pdf-render'

const ink = '#2a1d33'
const muted = '#74686a'
const rule = '#ede3d6'
const headFill = '#f6efe6'
const margin = 30
/** Room kept under the table for the total and the signature lines. */
const footer = 64

type AutoTable = typeof autoTableFn

/** Draws the note at `scale` (1 = normal); returns pages used. */
function draw(doc: jsPDF, autoTable: AutoTable, note: LoadNote, scale: number) {
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  doc.setLineWidth(0.5)
  doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(ink)
  doc.text(pdfText(note.business), margin, margin + 6)
  doc.setFontSize(12)
  doc.text(pdfText(note.title), width - margin, margin + 6, { align: 'right' })

  doc.setFontSize(8.5).setTextColor(ink)
  const info = [
    ['Folio', note.folio],
    ['Fecha', note.date],
    ['Repartidor', note.rider],
    ['Almacén', note.warehouse],
    ...(note.route ? [['Ruta', note.route]] : []),
  ]
  const column = (width - 2 * margin) / 2
  for (const [index, [label, value]] of info.entries()) {
    const x = margin + (index % 2) * column
    const y = margin + 22 + Math.floor(index / 2) * 12
    doc.setFont('helvetica', 'bold').text(`${label}:`, x, y)
    doc.setFont('helvetica', 'normal').text(pdfText(value), x + 54, y)
  }
  const top = margin + 22 + Math.ceil(info.length / 2) * 12 + 2
  doc.setDrawColor(rule).line(margin, top, width - margin, top)

  const font = 8.5 * scale
  const padding = 2.6 * scale
  const box = { cellWidth: 44, halign: 'center' as const, minCellHeight: 0 }
  autoTable(doc, {
    startY: top + 6,
    margin: { left: margin, right: margin, bottom: margin + footer },
    pageBreak: 'avoid',
    head: [[...note.head, ...note.returnHead].map(pdfText)],
    body: note.rows.map((row) => [
      pdfText(row.product),
      String(row.boxes || ''),
      String(row.pieces || ''),
      pdfText(row.boxPrice),
      pdfText(row.piecePrice),
      pdfText(row.amount),
      '',
      '',
      '',
      '',
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: font,
      textColor: ink,
      cellPadding: padding,
      lineColor: rule,
      lineWidth: 0.5,
      overflow: 'linebreak',
      minCellHeight: 17 * scale,
      valign: 'middle',
    },
    headStyles: {
      fillColor: headFill,
      textColor: muted,
      fontStyle: 'bold',
      fontSize: 7 * scale,
      halign: 'center',
      overflow: 'linebreak',
    },
    columnStyles: {
      1: { ...box, cellWidth: 36 },
      2: { ...box, cellWidth: 36 },
      3: { halign: 'right', cellWidth: 64 },
      4: { halign: 'right', cellWidth: 64 },
      5: { halign: 'right', cellWidth: 70 },
      6: { ...box, cellWidth: 48 },
      7: { ...box, cellWidth: 48 },
      8: { ...box, cellWidth: 40 },
      9: { ...box, cellWidth: 80 },
    },
  })
  const finalY = (doc as jsPDF & { lastAutoTable: { finalY: number } })
    .lastAutoTable.finalY
  let y = finalY + 14
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(ink)
  doc.text(`${note.totalLabel}  ${pdfText(note.total)}`, width - margin, y, {
    align: 'right',
  })
  doc.setFontSize(7).setTextColor(muted)
  doc.text(pdfText(note.settleLabel), margin, y - 4)
  doc.setDrawColor(ink).rect(margin, y, 150, 22)
  y += 36
  const signY = Math.min(y, height - margin - 12)
  doc.setDrawColor(ink)
  doc.line(margin, signY, margin + 170, signY)
  doc.line(width - margin - 170, signY, width - margin, signY)
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(muted)
  doc.text(pdfText(note.counterSignature), margin + 85, signY + 11, {
    align: 'center',
  })
  doc.text(pdfText(note.signature), width - margin - 85, signY + 11, {
    align: 'center',
  })
  return { pages: doc.getNumberOfPages(), bottom: signY + 12 }
}

/** The note on a single landscape letter sheet, shrunk until every row fits. */
export async function renderLoadNote(note: LoadNote): Promise<jsPDF> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const create = () =>
    new jsPDF({ unit: 'pt', format: 'letter', orientation: 'landscape' })
  const limit = create().internal.pageSize.getHeight() - margin
  let scale = 1
  for (; scale > 0.45; scale -= 0.05) {
    const { pages, bottom } = draw(create(), autoTable, note, scale)
    if (pages === 1 && bottom <= limit) break
  }
  const doc = create()
  draw(doc, autoTable, note, scale)
  return doc
}

/** Downloads the load note as a one-page PDF. */
export async function downloadLoadNote(note: LoadNote) {
  ;(await renderLoadNote(note)).save(note.filename)
}

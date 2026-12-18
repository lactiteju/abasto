import type { jsPDF } from 'jspdf'
import { pdfText } from '#/modules/reports/lib/pdf-render'
import {
  lineBoxes,
  sortedLines,
  totalBoxes,
  transferStatusLabel,
} from '#/modules/transfers/lib/transfer-labels'
import type { TransferListItem } from '#/modules/transfers/services/transfer-reads'

const ink = '#2a1d33'
const muted = '#74686a'
const rule = '#ede3d6'
const headFill = '#f6efe6'

export type TransferSheet = {
  title: string
  filename: string
  info: Array<[string, string]>
  head: Array<string>
  rows: Array<Array<string>>
  /** `Total enviado  12 cajas + 3 piezas` lines under the table. */
  totals: Array<string>
}

/** What the printed transfer shows: route, status, every line in boxes + pieces. */
export function buildTransferSheet(transfer: TransferListItem): TransferSheet {
  const received = transfer.receivedTotal !== null
  const lines = sortedLines(transfer.lines)
  const date = new Date(transfer.createdAt).toISOString().slice(0, 10)
  return {
    title: 'Traslado entre almacenes',
    filename: `traslado-${transfer.id.slice(0, 8)}.pdf`,
    info: [
      ['Origen', transfer.fromWarehouseName],
      ['Destino', transfer.toWarehouseName],
      ['Estado', transferStatusLabel(transfer.status)],
      ['Fecha', date],
      ['Enviado por', transfer.createdByName],
      ...(transfer.notes
        ? [['Notas', transfer.notes] as [string, string]]
        : []),
    ],
    head: [
      'Producto',
      'SKU',
      'Lote',
      'Enviado',
      ...(received ? ['Recibido'] : []),
    ],
    rows: lines.map((line) => [
      line.productName,
      line.sku || '-',
      line.lotCode || '-',
      lineBoxes(line.quantity, line),
      ...(received
        ? [
            line.receivedQuantity === null
              ? '-'
              : lineBoxes(line.receivedQuantity, line),
          ]
        : []),
    ]),
    totals: [
      `Total enviado: ${totalBoxes(lines, (line) => line.quantity)}`,
      ...(received
        ? [
            `Total recibido: ${totalBoxes(lines, (line) => line.receivedQuantity ?? 0)}`,
          ]
        : []),
    ],
  }
}

/** Draws the sheet on one letter page; libraries load on first use. */
export async function renderTransfer(
  transfer: TransferListItem,
): Promise<jsPDF> {
  const sheet = buildTransferSheet(transfer)
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const margin = 48
  const right = doc.internal.pageSize.getWidth() - margin
  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(ink)
  doc.text(pdfText(sheet.title), margin, margin + 8)
  doc.setFontSize(9).setTextColor(muted)
  let y = margin + 30
  for (const [label, value] of sheet.info) {
    doc.setFont('helvetica', 'bold').text(`${label}:`, margin, y)
    doc.setFont('helvetica', 'normal').text(pdfText(value), margin + 70, y)
    y += 14
  }
  doc.setDrawColor(rule).line(margin, y, right, y)
  autoTable(doc, {
    startY: y + 10,
    margin: { left: margin, right: margin },
    head: [sheet.head.map(pdfText)],
    body: sheet.rows.map((row) => row.map(pdfText)),
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: ink,
      cellPadding: 4,
      lineColor: rule,
      lineWidth: { bottom: 0.5 },
    },
    headStyles: { fillColor: headFill, textColor: muted, fontStyle: 'bold' },
  })
  let end =
    (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY + 20
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(ink)
  for (const total of sheet.totals) {
    doc.text(pdfText(total), right, end, { align: 'right' })
    end += 16
  }
  return doc
}

/** Downloads the transfer as a PDF. */
export async function downloadTransfer(transfer: TransferListItem) {
  ;(await renderTransfer(transfer)).save(buildTransferSheet(transfer).filename)
}

/** Opens the transfer PDF in a new tab with the print dialog. */
export async function printTransfer(transfer: TransferListItem) {
  const doc = await renderTransfer(transfer)
  doc.autoPrint()
  const url = URL.createObjectURL(doc.output('blob'))
  window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

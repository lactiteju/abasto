/**
 * What the landscape letter PDFs of "Resultados del mes" share: document,
 * heading, footer and table styles. jsPDF loads here, on the first download.
 */
import type { MonthlyExportMeta } from '#/modules/reports/lib/monthly-results-export-meta'
import { pdfText } from '#/modules/reports/lib/pdf-render'

export const margin = 28
export const ink = '#2a1d33'
export const muted = '#74686a'
export const plum = '#5b2a86'
export const band = '#fff8f0'

/** Margins of every table: the bottom one leaves room for the footer. */
export const tableMargin = {
  top: margin,
  left: margin,
  right: margin,
  bottom: margin + 14,
}
export const headStyles = {
  fillColor: plum,
  textColor: '#ffffff',
  fontStyle: 'bold',
} as const

export async function createPdf() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'l' })
  return { doc, autoTable }
}

type Doc = Awaited<ReturnType<typeof createPdf>>['doc']

/** Business, title, scope and generation lines. Returns where the table starts. */
export function drawHeading(
  doc: Doc,
  meta: MonthlyExportMeta,
  title: string,
): number {
  const y = margin + 8
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(plum)
  doc.text(pdfText(meta.business), margin, y)
  doc.setFontSize(11).setTextColor(ink)
  doc.text(pdfText(title), margin, y + 15)
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted)
  const by = meta.generatedBy ? ` · por ${meta.generatedBy}` : ''
  doc.text(
    pdfText(`${meta.scope} · Generado ${meta.generatedAt}${by}`),
    margin,
    y + 27,
  )
  return y + 36
}

/** Business and "Página n de m" at the foot of every page. */
export function drawFooter(doc: Doc, meta: MonthlyExportMeta) {
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(muted)
    doc.text(pdfText(meta.business), margin, height - margin + 14)
    doc.text(
      pdfText(`Página ${page} de ${pages}`),
      width - margin,
      height - margin + 14,
      { align: 'right' },
    )
  }
}

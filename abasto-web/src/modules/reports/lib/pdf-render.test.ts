import { describe, expect, test } from 'bun:test'
import { pdfText } from '#/modules/reports/lib/pdf-render'

describe('pdfText', () => {
  test('keeps Spanish letters and swaps typographic marks for plain ones', () => {
    expect(pdfText('Crema Ácida “Alpura” 426 ml – 1½ L…')).toBe(
      'Crema Ácida "Alpura" 426 ml - 1½ L...',
    )
    expect(pdfText('Don José’s · −$50.00')).toBe("Don José's · -$50.00")
  })

  test('drops what the PDF font cannot draw instead of printing garbage', () => {
    expect(pdfText('Leche 🥛 Lala ✓')).toBe('Leche Lala')
  })
})

describe('renderPdfReport', () => {
  const report = (count: number) => ({
    heading: 'Conteo',
    lines: ['Línea'],
    filename: 'x.pdf',
    footer: 'pie',
    sections: [
      {
        title: 'Proveedor',
        head: ['Producto', 'Conteo'],
        rows: Array.from({ length: count }, (_, i) => [`P${i}`, '']),
        minRowHeight: 17,
      },
    ],
  })

  test('fits a long table on one sheet when asked to', async () => {
    const { renderPdfReport } = await import('#/modules/reports/lib/pdf-render')
    const doc = await renderPdfReport(report(60), { onePage: true })
    expect(doc.getNumberOfPages()).toBe(1)
  })

  test('keeps the normal layout, with page breaks, otherwise', async () => {
    const { renderPdfReport } = await import('#/modules/reports/lib/pdf-render')
    const doc = await renderPdfReport(report(60))
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
  })
})

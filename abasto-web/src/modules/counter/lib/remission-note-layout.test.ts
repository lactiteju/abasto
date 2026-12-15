import { describe, expect, test } from 'bun:test'
import type { RemissionNote } from '#/modules/counter/lib/remission-note'
import { renderRemissionNote } from '#/modules/counter/lib/remission-note-pdf'

const noteWith = (lines: number): RemissionNote => ({
  business: 'Distribuidora de Lácteos',
  title: 'NOTA DE REMISIÓN',
  folio: 'P-0001',
  date: '9 dic 2026',
  customer: 'Victor Martínez Jiménez',
  warehouse: 'Tejupilco',
  head: ['CANT.', 'SKU', 'ARTÍCULO', 'PRECIO', 'IMPORTE'],
  rows: Array.from({ length: lines }, (_, i) => [
    '3',
    `SKU-${i}`,
    `Yoghurt Cereal Fresa con Hojuelas Azucaradas ${i} 125 gr Caja`,
    '$219.55',
    '$658.65',
  ]),
  totalLabel: 'TOTAL',
  total: '$25,000.00',
  paidMark: 'PAGADO',
  signature: 'Recibí de conformidad',
  filename: 'nota.pdf',
})

describe('remission note sheet', () => {
  test('a long note still prints both copies side by side on one sheet', async () => {
    const doc = await renderRemissionNote(noteWith(22))
    expect(doc.getNumberOfPages()).toBe(1)
    const { width, height } = doc.internal.pageSize
    expect(width).toBeGreaterThan(height)
    const pdf = doc.output()
    expect(pdf).toContain('Original')
    expect(pdf).toContain('Copia')
  })

  test('a short note keeps the portrait top and bottom halves', async () => {
    const doc = await renderRemissionNote(noteWith(3))
    expect(doc.getNumberOfPages()).toBe(1)
    const { width, height } = doc.internal.pageSize
    expect(height).toBeGreaterThan(width)
  })

  test('a note too long for any one-sheet layout falls back to a page per copy', async () => {
    const doc = await renderRemissionNote(noteWith(80))
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    const { width, height } = doc.internal.pageSize
    expect(height).toBeGreaterThan(width)
  })
})

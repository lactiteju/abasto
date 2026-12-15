import { describe, expect, test } from 'bun:test'

import { renderRemissionNote } from '#/modules/counter/lib/remission-note-pdf'
import type { RemissionNote } from '#/modules/counter/lib/remission-note'

const noteWith = (lines: number): RemissionNote => ({
  business: 'Distribuidora del Sur',
  title: 'NOTA DE REMISIÓN',
  folio: 'PED-F464FB55',
  date: '18 de noviembre de 2026',
  customer: 'Albino',
  warehouse: 'Tejupilco',
  head: ['CANT.', 'SKU', 'ARTÍCULO', 'PRECIO', 'IMPORTE'],
  rows: Array.from({ length: lines }, (_, i) => [
    String(i + 1),
    `SKU-${i}`,
    `Alpura Vaquitas Fresa 180 ml Caja ${i}`,
    '$221.41',
    '$664.23',
  ]),
  totalLabel: 'TOTAL',
  total: '$2,214.10',
  paidMark: 'PAGADO',
  signature: 'Recibí de conformidad',
  filename: 'nota-PED-F464FB55.pdf',
})

describe('remission note PDF', () => {
  test('a usual order prints original and copy on one letter sheet', async () => {
    const doc = await renderRemissionNote(noteWith(3))
    expect(doc.getNumberOfPages()).toBe(1)
    const pdf = doc.output()
    expect(pdf).toContain('Original')
    expect(pdf).toContain('Copia')
  })

  test('twelve lines still fit half a sheet', async () => {
    expect((await renderRemissionNote(noteWith(12))).getNumberOfPages()).toBe(1)
  })

  test('a long order still prints both copies on one landscape sheet', async () => {
    const doc = await renderRemissionNote(noteWith(30))
    expect(doc.getNumberOfPages()).toBe(1)
    const { width, height } = doc.internal.pageSize
    expect(width).toBeGreaterThan(height)
  })

  test('prints the party label and the summary lines under the total', async () => {
    const doc = await renderRemissionNote({
      ...noteWith(2),
      partyLabel: 'Repartidor',
      extraTotals: [
        ['Entregado', '$100.00'],
        ['Faltante', '$5.00'],
      ],
    })
    const pdf = doc.output()
    expect(pdf).toContain('Repartidor')
    expect(pdf).toContain('Entregado')
    expect(pdf).toContain('Faltante')
    expect(doc.getNumberOfPages()).toBe(1)
  })

  test('prints the box and piece counts left of the total in every layout', async () => {
    for (const lines of [3, 30, 70]) {
      const doc = await renderRemissionNote({
        ...noteWith(lines),
        counts: ['Total de cajas: 12', 'Piezas: 3'],
      })
      const pdf = doc.output()
      expect(pdf).toContain('Total de cajas: 12')
      expect(pdf).toContain('Piezas: 3')
    }
  })

  test('Spanish text, long names and the stamp render without throwing', async () => {
    const doc = await renderRemissionNote({
      ...noteWith(0),
      customer: 'Niño Ñandú Peña',
      rows: [
        [
          '1',
          'LE-1',
          'Leche Ñandú ' + 'deslactosada '.repeat(12),
          '$1.00',
          '$1.00',
        ],
        ['2', '', 'Yogur día áéíóú ü', '$2.00', '$4.00'],
        ['3', 'EM-3', 'Emoji 🥛 y “comillas” – raya', '$3.00', '$9.00'],
      ],
    })
    expect(doc.getNumberOfPages()).toBe(1)
    expect(doc.output()).toContain('PAGADO')
  })

  test('the SKU prints in its own column, or before the name in a narrow copy', async () => {
    const half = (await renderRemissionNote(noteWith(3))).output()
    expect(half).toContain('SKU')
    expect(half).toContain('SKU-2')
    const narrow = (await renderRemissionNote(noteWith(22))).output()
    expect(narrow).not.toContain('(SKU) Tj')
    expect(narrow).toMatch(/\(SKU-21 \S+ Alpura/)
  })
})

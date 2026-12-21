import { describe, expect, test } from 'bun:test'

import {
  buildRemissionNote,
  noteCounts,
  noteFilename,
} from '#/modules/counter/lib/remission-note'
import { formatCents } from '#/modules/pricing/lib/money'

const order = {
  id: '3f2a9c1e-aaaa-bbbb-cccc-000000000000',
  customerName: 'Abarrotes Lupita',
  totalCents: 35000,
  deliveryFeeCents: 0,
  createdAt: new Date('2026-11-16T15:00:00Z'),
  closedAt: new Date('2026-11-17T18:00:00Z'),
  lines: [
    {
      sku: 'ARR-10',
      productName: 'Arroz',
      presentationName: 'Caja 10 kg',
      factor: 10,
      quantity: 2,
      unitPriceCents: 10000,
      lineTotalCents: 20000,
    },
    {
      sku: '',
      productName: 'Frijol',
      presentationName: 'Bulto',
      factor: 25,
      quantity: 3,
      unitPriceCents: 5000,
      lineTotalCents: 15000,
    },
  ],
} as unknown as Parameters<typeof buildRemissionNote>[0]

const meta = { business: 'Abasto', warehouseName: 'Central' }

describe('remission note', () => {
  const note = buildRemissionNote(order, meta)

  test('header carries folio, customer, warehouse and filename', () => {
    expect(note.title).toBe('NOTA DE REMISIÓN')
    expect(note.folio).toBe('PED-3F2A9C1E')
    expect(note.customer).toBe('Abarrotes Lupita')
    expect(note.warehouse).toBe('Central')
    expect(note.business).toBe('Abasto')
    expect(note.filename).toBe('Abarrotes Lupita 17-11-2026 PED-3F2A9C1E.pdf')
    expect(note.date).toContain('17')
  })

  test('filename: party, business-day date and folio, safe for Windows', () => {
    // 05:30 UTC on the 18th is still the 17th in Mexico City.
    const late = new Date('2026-11-18T05:30:00Z')
    expect(
      noteFilename('Baratero del Sur / Luvianos', late, 'PED-9A084C59'),
    ).toBe('Baratero del Sur - Luvianos 17-11-2026 PED-9A084C59.pdf')
    expect(noteFilename('  José: "La Güera"?  ', late, 'PED-1')).toBe(
      'José La Güera 17-11-2026 PED-1.pdf',
    )
    expect(noteFilename('  ', late, 'PED-1')).toBe('nota 17-11-2026 PED-1.pdf')
    expect(
      noteFilename('A'.repeat(200), late, 'PED-1').length,
    ).toBeLessThanOrEqual(100)
  })

  test('one row per line and the total', () => {
    expect(note.rows).toEqual([
      [
        '2',
        'ARR-10',
        'Arroz Caja 10 kg',
        formatCents(10000),
        formatCents(20000),
      ],
      ['3', '', 'Frijol Bulto', formatCents(5000), formatCents(15000)],
    ])
    expect(note.head).toEqual(['CANT.', 'SKU', 'ARTÍCULO', 'PRECIO', 'IMPORTE'])
    expect(note.total).toBe(formatCents(35000))
    expect(note.paidMark).toBe('PAGADO')
  })

  test('a delivery order lists the fee as its own line', () => {
    const delivery = buildRemissionNote(
      { ...order, totalCents: 37500, deliveryFeeCents: 2500 },
      meta,
    )
    expect(delivery.rows).toHaveLength(3)
    expect(delivery.rows[2]).toEqual([
      '1',
      '',
      'Envío a domicilio',
      formatCents(2500),
      formatCents(2500),
    ])
    expect(note.rows).toHaveLength(2)
  })

  test('a reserved order carries no PAGADO stamp', () => {
    const reserved = buildRemissionNote({ ...order, status: 'Reservado' }, meta)
    expect(reserved.paidMark).toBe('')
    const picked = buildRemissionNote({ ...order, status: 'Recogido' }, meta)
    expect(picked.paidMark).toBe('PAGADO')
  })

  test('counts boxes, and pieces only when there are any', () => {
    expect(note.counts).toEqual(['Total de cajas: 5'])
    const mixed = buildRemissionNote(
      {
        ...order,
        lines: [
          ...order.lines,
          {
            ...order.lines[0],
            presentationName: 'Pieza',
            factor: 1,
            quantity: 4,
          },
        ],
      },
      meta,
    )
    expect(mixed.counts).toEqual(['Total de cajas: 5', 'Piezas: 4'])
    expect(noteCounts([])).toEqual(['Total de cajas: 0'])
  })

  test('falls back to the creation date when not closed', () => {
    const open = buildRemissionNote({ ...order, closedAt: null }, meta)
    expect(open.date).toContain('16')
  })
})

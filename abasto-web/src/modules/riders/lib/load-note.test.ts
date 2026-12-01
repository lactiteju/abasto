import { describe, expect, test } from 'bun:test'

import { buildLoadNote } from '#/modules/riders/lib/load-note'

const meta = { business: 'Abasto', warehouseName: 'Central' }

const allocation = (quantity: number) => ({
  lotId: 'lot',
  quantity,
  priceCents: 1000,
  priceFactor: 12,
  pieceCents: 150,
  leftoverQuantity: null,
  soldQuantity: null,
  scrapQuantity: null,
})

const line = (name: string, assigned: number) => ({
  id: name,
  productId: name,
  productName: name,
  boxFactor: 12,
  assignedQuantity: assigned,
  leftoverQuantity: null,
  soldQuantity: null,
  scrapQuantity: null,
  routePayCents: 0,
  allocations: [allocation(assigned)],
})

const assignment = {
  id: '3f2a9c1e-aaaa-bbbb-cccc-000000000000',
  riderName: 'Beto',
  lines: [line('Leche', 30), line('Queso', 12)],
}
const now = new Date('2026-11-29T18:30:00Z')

describe('buildLoadNote', () => {
  const note = buildLoadNote(assignment, meta, now)

  test('header', () => {
    expect(note.title).toBe('NOTA DE CARGA')
    expect(note.folio).toBe('REP-3F2A9C1E')
    expect(note.customer).toBe('Beto')
    expect(note.partyLabel).toBe('Repartidor')
    expect(note.warehouse).toBe('Central')
    expect(note.date).toContain('2026')
    expect(note.date).toContain(':')
    expect(note.filename).toBe('Carga Beto 29-11-2026 REP-3F2A9C1E.pdf')
  })

  test('assigned boxes and pieces at the frozen prices', () => {
    // Leche 30 = 2 boxes ($20) + 6 pieces ($9); Queso 12 = 1 box ($10).
    expect(note.rows).toEqual([
      ['2', 'Leche (caja de 12)', '$10.00', '$20.00'],
      ['6', 'Leche (pieza)', '$1.50', '$9.00'],
      ['1', 'Queso (caja de 12)', '$10.00', '$10.00'],
    ])
    expect(note.total).toBe('$39.00')
  })

  test('no paid stamp, Entregó / Recibió signatures', () => {
    expect(note.paidMark).toBe('')
    expect(note.counterSignature).toBe('Entregó')
    expect(note.signature).toBe('Recibió')
  })

  test('empty load has no rows and a zero total', () => {
    const empty = buildLoadNote({ ...assignment, lines: [] }, meta, now)
    expect(empty.rows).toEqual([])
    expect(empty.total).toBe('$0.00')
  })
})

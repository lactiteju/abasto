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

const line = (name: string, assigned: number, productId = name) => ({
  id: `${name}-${assigned}`,
  productId,
  productName: name,
  sku: '',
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
  lines: [line('Leche', 30), line('Queso', 12), line('Yogur', 5)],
}
const now = new Date('2026-11-29T18:30:00Z')

describe('buildLoadNote', () => {
  const note = buildLoadNote(assignment, meta, now)

  test('header', () => {
    expect(note.title).toBe('NOTA DE CARGA')
    expect(note.folio).toBe('REP-3F2A9C1E')
    expect(note.rider).toBe('Beto')
    expect(note.warehouse).toBe('Central')
    expect(note.date).toContain('2026')
    expect(note.filename).toBe('Carga Beto 29-11-2026 REP-3F2A9C1E.pdf')
    expect(note.head).toEqual([
      'ARTÍCULO',
      'CAJAS',
      'PIEZAS',
      'PRECIO CAJA',
      'PRECIO PIEZA',
      'IMPORTE',
    ])
    expect(note.returnHead).toEqual([
      'DEVOLUCIÓN CAJAS',
      'DEVOLUCIÓN PIEZAS',
      'MERMA',
      'TOTAL A LIQUIDAR',
    ])
    expect(note.settleLabel).toBe('TOTAL A LIQUIDAR')
  })

  test('one row per product with boxes and pieces apart', () => {
    expect(note.rows).toEqual([
      {
        product: 'Leche',
        boxes: 2,
        pieces: 6,
        boxPrice: '$10.00',
        piecePrice: '$1.50',
        amount: '$29.00',
      },
      {
        product: 'Queso',
        boxes: 1,
        pieces: 0,
        boxPrice: '$10.00',
        piecePrice: '—',
        amount: '$10.00',
      },
      {
        product: 'Yogur',
        boxes: 0,
        pieces: 5,
        boxPrice: '—',
        piecePrice: '$1.50',
        amount: '$7.50',
      },
    ])
    expect(note.total).toBe('$46.50')
  })

  test('lines of the same product are added into one row', () => {
    const merged = buildLoadNote(
      { ...assignment, lines: [line('Leche', 12, 'p'), line('Leche', 3, 'p')] },
      meta,
      now,
    )
    expect(merged.rows).toHaveLength(1)
    expect(merged.rows[0]).toMatchObject({ boxes: 1, pieces: 3 })
    expect(merged.total).toBe('$14.50')
  })

  test('signatures', () => {
    expect(note.counterSignature).toBe('Entregó')
    expect(note.signature).toBe('Recibió')
  })

  test('empty load has no rows and a zero total', () => {
    const empty = buildLoadNote({ ...assignment, lines: [] }, meta, now)
    expect(empty.rows).toEqual([])
    expect(empty.total).toBe('$0.00')
  })
})

describe('buildLoadNote · route', () => {
  test('no route: the note has none', () => {
    expect(buildLoadNote(assignment, meta, now).route).toBeNull()
  })

  test('name only while the path is not computed', () => {
    const note = buildLoadNote(
      {
        ...assignment,
        routeName: 'Ruta Norte',
        routeDistanceKm: null,
        routeDurationMin: null,
      },
      meta,
      now,
    )
    expect(note.route).toBe('Ruta Norte')
  })

  test('name with km and minutes once computed', () => {
    const note = buildLoadNote(
      {
        ...assignment,
        routeName: 'Ruta Norte',
        routeDistanceKm: 42.34,
        routeDurationMin: 95,
      },
      meta,
      now,
    )
    expect(note.route).toBe('Ruta Norte · 42.3 km · 1 h 35 min')
  })
})

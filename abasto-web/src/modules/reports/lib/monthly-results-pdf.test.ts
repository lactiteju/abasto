import { describe, expect, test } from 'bun:test'
import {
  buildBoxesPdf,
  buildDailySalesPdf,
} from '#/modules/reports/lib/monthly-results-pdf'
import {
  boxesFilename,
  dailyFilename,
} from '#/modules/reports/lib/monthly-results-sheet'
import type { MonthlyResults } from '#/modules/reports/types/monthly-results'

const meta = {
  business: 'Tejulácteos',
  scope: 'Almacén Tejupilco',
  generatedAt: '23 dic 2026',
}
const totals = {
  orders: 1,
  revenueCents: 100_00,
  costCents: 80_00,
  marginCents: 20_00,
  boxes: 2,
}
const results: MonthlyResults = {
  month: '2026-12',
  span: 'month',
  range: { from: '2026-12-01', to: '2026-12-31' },
  through: '2026-12-02',
  days: ['2026-12-01', '2026-12-02'],
  byDay: [
    { day: '2026-12-01', ...totals },
    { day: '2026-12-02', ...totals },
  ],
  products: [
    {
      productId: 'p',
      name: 'Leche entera',
      sku: 'L1',
      stockUnits: 1,
      position: 0,
      boxName: 'Caja 12',
      boxFactor: 12,
      boxesByDay: { '2026-12-01': 2 },
      boxes: 2,
      revenueCents: 100_00,
      costCents: 80_00,
      marginCents: 20_00,
      marginPerBoxCents: 10_00,
    },
  ],
  totals,
  previous: totals,
}

describe('monthly PDFs', () => {
  test('the daily sale has its own file with only its table', async () => {
    const text = (await buildDailySalesPdf(results, meta)).output()
    expect(text).toContain('VENTA DIARIA')
    expect(text).not.toContain('PRODUCTO')
    expect(text).toContain('1 de 1')
  })

  test('the boxes by product have their own file', async () => {
    const text = (await buildBoxesPdf(results, meta)).output()
    expect(text).toContain('Leche entera')
    expect(text).toContain('PRODUCTO')
    expect(text).not.toContain('VENTA DIARIA')
  })

  test('are named as the Excel files, with .pdf', () => {
    expect(dailyFilename(results, 'pdf')).toBe('ventas-diarias-2026-12.pdf')
    expect(boxesFilename(results, 'pdf')).toBe('cajas-por-producto-2026-12.pdf')
    expect(dailyFilename(results)).toBe('ventas-diarias-2026-12.xlsx')
    expect(boxesFilename(results)).toBe('cajas-por-producto-2026-12.xlsx')
  })
})

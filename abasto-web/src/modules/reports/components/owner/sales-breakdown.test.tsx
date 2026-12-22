import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import type { MarginReport } from '#/modules/executive/types/profitability'
import { SalesBreakdown } from '#/modules/reports/components/owner/sales-breakdown'

const totals = {
  orders: 1,
  units: 1,
  revenueCents: 100,
  costCents: 50,
  marginCents: 50,
  marginBps: 5000,
}
const row = (key: string, name: string) => ({ ...totals, key, name })

const render = (warehouses: number, suppliers: number) => {
  const margin: MarginReport = {
    range: { from: '2026-11-09', to: '2026-11-13' },
    warehouses: [],
    summary: totals,
    byProduct: [{ ...row('p1', 'Leche'), sku: 'L1', unit: 'pieza' }],
    byWarehouse: ['Arcelia', 'Tejupilco']
      .slice(0, warehouses)
      .map((name) => row(name, name)),
    bySupplier: ['LALA', 'Alpura']
      .slice(0, suppliers)
      .map((name) => row(name, name)),
  }
  return renderToStaticMarkup(<SalesBreakdown margin={margin} />)
}

describe('SalesBreakdown', () => {
  test('offers every view and starts by warehouse with several rows', () => {
    const html = render(2, 2)
    expect(html).toMatch(/aria-pressed="true"[^>]*>Por almacén</)
    expect(html).toContain('>Por proveedor<')
    expect(html).toContain('>Por producto<')
  })

  test('hides the warehouse view when it would have one row', () => {
    const html = render(1, 2)
    expect(html).not.toContain('Por almacén')
    expect(html).toMatch(/aria-pressed="true"[^>]*>Por proveedor</)
  })

  test('with only products left there is no switch', () => {
    const html = render(1, 1)
    expect(html).not.toContain('aria-pressed')
    expect(html).not.toContain('Por proveedor')
    expect(html).toContain('>Productos</h3>')
    expect(html).toContain('Leche')
  })
})

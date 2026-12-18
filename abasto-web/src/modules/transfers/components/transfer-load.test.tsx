import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { TransferLoadTable } from '#/modules/transfers/components/transfer-load-table'
import { loadSummary } from '#/modules/transfers/lib/transfer-labels'

const line = (
  id: string,
  name: string,
  quantity: number,
  got: number | null,
) => ({
  id,
  productId: id,
  productName: name,
  sku: id === 'b' ? '' : 'SKU-' + id,
  imageUrl: null,
  unit: 'pieza',
  packName: 'Caja',
  factor: 12,
  lotCode: 'L1',
  expiresOn: null,
  quantity,
  receivedQuantity: got,
})

describe('transfer load', () => {
  test('summarizes products and total', () => {
    expect(
      loadSummary({
        sentTotal: 9,
        lines: [line('a', 'Zeta', 8, null), line('b', 'Alfa', 1, null)],
      }),
    ).toBe('2 productos · 9 piezas')
  })

  test('table sorts by name and hides Recibido until received', () => {
    const lines = [line('a', 'Zeta', 8, null), line('b', 'Alfa', 1, null)]
    const html = renderToStaticMarkup(
      <TransferLoadTable transfer={{ lines, receivedTotal: null }} />,
    )
    expect(html.indexOf('Alfa')).toBeLessThan(html.indexOf('Zeta'))
    expect(html).not.toContain('Recibido')
    expect(html).toContain('SKU-a')
  })

  test('shows received column with differences', () => {
    const html = renderToStaticMarkup(
      <TransferLoadTable
        transfer={{ lines: [line('a', 'Zeta', 8, 5)], receivedTotal: 5 }}
      />,
    )
    expect(html).toContain('Recibido')
    expect(html).toContain('5 piezas')
    expect(html).toContain('8 piezas')
  })

  test('shows boxes plus loose pieces', () => {
    const html = renderToStaticMarkup(
      <TransferLoadTable
        transfer={{ lines: [line('a', 'Zeta', 41, 36)], receivedTotal: 36 }}
      />,
    )
    expect(html).toContain('3 cajas + 5 piezas')
    expect(html).toContain('3 cajas')
    expect(
      loadSummary({ sentTotal: 41, lines: [line('a', 'Zeta', 41, null)] }),
    ).toBe('1 producto · 3 cajas + 5 piezas')
  })
})

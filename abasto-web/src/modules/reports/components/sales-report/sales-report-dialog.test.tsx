import { afterAll, describe, expect, mock, test } from 'bun:test'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import * as largeDialog from '#/components/large-dialog'

const actual = { ...largeDialog }
// The real dialog renders in a portal, which static markup does not include.
mock.module('#/components/large-dialog', () => ({
  LargeDialog: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
afterAll(() => mock.module('#/components/large-dialog', () => actual))

const { SalesReportDialog } =
  await import('#/modules/reports/components/sales-report/sales-report-dialog')

const initial = {
  from: '2026-11-01',
  to: '2026-11-25',
  warehouseId: '',
  customerId: '',
  supplierId: '',
}
const tejupilco = { id: 'w1', name: 'Tejupilco' }
const sultepec = { id: 'w2', name: 'Sultepec' }

const render = (
  warehouses: Array<{ id: string; name: string }>,
  fixedWarehouseId?: string,
) =>
  renderToStaticMarkup(
    <SalesReportDialog
      initial={initial}
      warehouses={warehouses}
      suppliers={[]}
      fixedWarehouseId={fixedWarehouseId}
      today="2026-11-29"
      onRun={() => undefined}
      onClose={() => undefined}
    />,
  )

/** The Agencia trigger: its attributes and what it shows. */
const agencia = (html: string) =>
  /<button[^>]*aria-label="Agencia del reporte"[^>]*>.*?data-slot="select-value"[^>]*>([^<]*)</.exec(
    html,
  )

describe('SalesReportDialog agencia', () => {
  test('with several warehouses it starts on Todas and can be changed', () => {
    const match = agencia(render([tejupilco, sultepec]))
    expect(match?.[1]).toBe('Todas')
    expect(match?.[0]).not.toContain('disabled=""')
  })

  test('a single warehouse is preselected and cannot be changed', () => {
    const html = render([tejupilco], 'w1')
    const match = agencia(html)
    expect(match?.[1]).toBe('Tejupilco')
    expect(match?.[0]).toContain('disabled=""')
    expect(html).toMatch(/>w1<\/textarea>/)
  })
})

import { describe, expect, test } from 'bun:test'
import {
  parseSalesReportSearch,
  prefillSalesForm,
  salesRangeError,
  salesReportInputOf,
  searchOfSalesForm,
  withoutSalesReport,
} from '#/modules/reports/lib/sales-report-search'

describe('sales report search', () => {
  test('junk stays out of the URL', () => {
    expect(parseSalesReportSearch({})).toEqual({})
    expect(
      parseSalesReportSearch({
        ventas: 'no',
        vdesde: '2026-13-01',
        vhasta: 5,
        valmacen: '',
      }),
    ).toEqual({})
  })

  test('keeps a well-formed report', () => {
    const raw = {
      ventas: 1,
      vdesde: '2026-11-01',
      vhasta: '2026-11-25',
      valmacen: 'w1',
      vcliente: 'c1',
      vproveedor: 's1',
    }
    expect(parseSalesReportSearch(raw)).toEqual({ ...raw, ventas: true })
    expect(parseSalesReportSearch({ ventas: 'true' })).toEqual({ ventas: true })
  })

  test('builds the server input only for an open report with a range', () => {
    expect(salesReportInputOf({})).toBeUndefined()
    expect(salesReportInputOf({ ventas: true, vdesde: '2026-11-01' })).toBeUndefined()
    expect(
      salesReportInputOf({
        ventas: true,
        vdesde: '2026-11-01',
        vhasta: '2026-11-25',
        vcliente: 'c1',
      }),
    ).toEqual({ from: '2026-11-01', to: '2026-11-25', customerId: 'c1' })
  })

  test('the form maps to the search and back to Todos', () => {
    expect(
      searchOfSalesForm({
        from: '2026-11-01',
        to: '2026-11-02',
        warehouseId: '',
        customerId: 'c1',
        supplierId: '',
      }),
    ).toEqual({
      ventas: true,
      vdesde: '2026-11-01',
      vhasta: '2026-11-02',
      valmacen: undefined,
      vcliente: 'c1',
      vproveedor: undefined,
    })
  })

  test('the dashboard deps drop the report keys', () => {
    expect(
      withoutSalesReport({ periodo: 'month', ventas: true, vdesde: '2026-11-01' }),
    ).toEqual({ periodo: 'month' })
  })

  test('prefills from the period on screen, capped to today and 92 days', () => {
    const today = '2026-11-29'
    const empty = { warehouseId: '', customerId: '', supplierId: '' }
    expect(
      prefillSalesForm({ from: '2026-11-23', to: '2026-11-29' }, today, {}),
    ).toEqual({ from: '2026-11-23', to: '2026-11-29', ...empty })
    expect(
      prefillSalesForm({ from: '2026-11-23', to: '2026-12-06' }, today, {}).to,
    ).toBe(today)
    expect(
      prefillSalesForm({ from: '2026-01-01', to: '2026-11-29' }, today, {})
        .from,
    ).toBe('2026-08-30')
    expect(prefillSalesForm(undefined, today, {})).toEqual({
      from: today,
      to: today,
      ...empty,
    })
  })

  test('editing starts from the open report', () => {
    expect(
      prefillSalesForm(undefined, '2026-11-29', {
        ventas: true,
        vdesde: '2026-11-01',
        vhasta: '2026-11-05',
        vcliente: 'c1',
      }),
    ).toEqual({
      from: '2026-11-01',
      to: '2026-11-05',
      warehouseId: '',
      customerId: 'c1',
      supplierId: '',
    })
  })

  test('validates the range like the server', () => {
    const today = '2026-11-29'
    expect(salesRangeError({ from: '2026-11-01', to: '2026-11-29' }, today)).toBeUndefined()
    expect(salesRangeError({ from: '', to: '2026-11-29' }, today)).toBe(
      'Elige un rango de fechas válido.',
    )
    expect(salesRangeError({ from: '2026-11-10', to: '2026-11-01' }, today)).toBe(
      'Elige un rango de fechas válido.',
    )
    expect(salesRangeError({ from: '2026-11-10', to: '2026-12-01' }, today)).toBe(
      'Elige fechas que no sean futuras.',
    )
    expect(salesRangeError({ from: '2026-01-01', to: '2026-11-29' }, today)).toBe(
      'Elige un rango de hasta 92 días.',
    )
  })
})

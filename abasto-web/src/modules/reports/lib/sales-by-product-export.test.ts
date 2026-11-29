import { describe, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'
import { buildSalesPdf } from '#/modules/reports/lib/sales-by-product-pdf'
import {
  salesFilename,
  salesFilterLines,
} from '#/modules/reports/lib/sales-by-product-sheet'
import { buildSalesXlsx } from '#/modules/reports/lib/sales-by-product-xlsx'
import type { SalesByProduct } from '#/modules/reports/types/sales-by-product'

const meta = {
  business: 'Tejulácteos',
  scope: '',
  generatedAt: '29 nov 2026, 10:30',
  generatedBy: 'Ana',
}

const report: SalesByProduct = {
  filters: {
    from: '2026-11-01',
    to: '2026-11-25',
    warehouse: 'Centro',
    customer: null,
    supplier: null,
  },
  rows: [
    {
      productId: 'p1',
      sku: 'L1',
      name: 'Leche',
      boxes: 12.5,
      revenueCents: 123456,
      profitCents: 20000,
    },
    {
      productId: 'p2',
      sku: 'A1',
      name: 'Aceite',
      boxes: 3,
      revenueCents: 50000,
      profitCents: 5000,
    },
  ],
  totals: { boxes: 15.5, revenueCents: 173456, profitCents: 25000 },
}

describe('sales by product exports', () => {
  test('filters read Todos for what is not narrowed', () => {
    expect(salesFilterLines(report)).toEqual([
      ['Periodo', '1 al 25 nov 2026'],
      ['Agencia', 'Centro'],
      ['Cliente', 'Todos'],
      ['Proveedor', 'Todos'],
    ])
  })

  test('file names carry the period', () => {
    expect(salesFilename(report.filters, 'pdf')).toBe(
      'ventas-2026-11-01-al-2026-11-25.pdf',
    )
    expect(
      salesFilename({ ...report.filters, from: '2026-11-25' }, 'xlsx'),
    ).toBe('ventas-2026-11-25.xlsx')
  })

  test('the PDF lists filters, rows and the totals row', () => {
    const pdf = buildSalesPdf(report, meta)
    expect(pdf.filename).toBe('ventas-2026-11-01-al-2026-11-25.pdf')
    expect(pdf.lines).toContain('Cliente: Todos')
    expect(pdf.sections[0].head).toEqual([
      'SKU',
      'Producto',
      'Cajas vendidas',
      'Total de venta',
      'Total ganancia',
    ])
    expect(pdf.sections[0].rows[0]).toEqual([
      'L1',
      'Leche',
      '12.5',
      '$1,234.56',
      '$200.00',
    ])
    expect(pdf.sections[0].foot).toEqual([
      '',
      'Total',
      '15.5',
      '$1,734.56',
      '$250.00',
    ])
  })

  test('the Excel has the header, one row per product and the totals', async () => {
    const buffer = await buildSalesXlsx(report, meta)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.getWorksheet('Reporte de ventas')!
    expect(sheet.getCell('A3').value).toBe('Periodo: 1 al 25 nov 2026')
    expect(sheet.getCell('A5').value).toBe('Cliente: Todos')
    const header = sheet.getRow(8)
    expect(header.getCell(1).value).toBe('SKU')
    expect(sheet.getRow(9).getCell(4).value).toBe(1234.56)
    expect(sheet.getRow(11).getCell(2).value).toBe('Total')
    expect(sheet.getRow(11).getCell(5).value).toBe(250)
  })

  test('an empty report says so instead of printing totals', async () => {
    const empty: SalesByProduct = {
      ...report,
      rows: [],
      totals: { boxes: 0, revenueCents: 0, profitCents: 0 },
    }
    expect(buildSalesPdf(empty, meta).sections[0].rows).toEqual([])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await buildSalesXlsx(empty, meta))
    const sheet = workbook.getWorksheet('Reporte de ventas')!
    expect(sheet.getRow(9).getCell(1).value).toBe(
      'No hay ventas con estos filtros.',
    )
    expect(sheet.rowCount).toBe(9)
  })
})

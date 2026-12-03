import { describe, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'
import {
  buildInventoryCountXlsx,
  countXlsxFilename,
} from '#/modules/inventory/lib/inventory-count-xlsx'
import type { PdfDocument } from '#/modules/reports/lib/pdf-report'

const head = ['Producto', 'SKU', 'Existencia', 'Caducidad', 'Conteo']
const count: PdfDocument = {
  heading: 'Conteo de inventario · Tejupilco',
  lines: ['Abasto · Tejupilco', 'Fecha: 18/11/2026'],
  filename: 'inventario-tejupilco-2026-11-18.pdf',
  footer: 'x',
  sections: [
    {
      title: 'Lala',
      head,
      rows: [
        ['Leche', 'L1', '3 cajas', '20/12/2026', ''],
        ['Crema', 'L2', '1 caja', '—', ''],
      ],
    },
    { title: 'Sin proveedor', head, rows: [['Sal', 'S1', '2 cajas', '—', '']] },
  ],
}

describe('inventory count workbook', () => {
  test('header, supplier groups and blank count column', async () => {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await buildInventoryCountXlsx(count, 'Abasto'))
    const sheet = workbook.getWorksheet('Conteo')!
    expect(sheet.getCell('A1').value).toBe('Conteo de inventario · Tejupilco')
    expect(sheet.getCell('A2').value).toBe('Abasto · Tejupilco')
    expect(sheet.getCell('A3').value).toBe('Fecha: 18/11/2026')
    expect(sheet.getCell('A5').value).toBe('Lala')
    expect((sheet.getRow(6).values as Array<unknown>).slice(1)).toEqual(head)
    expect((sheet.getRow(7).values as Array<unknown>).slice(1, 5)).toEqual([
      'Leche',
      'L1',
      '3 cajas',
      '20/12/2026',
    ])
    expect(sheet.getCell('E7').value ?? '').toBe('')
    expect(sheet.getCell('A10').value).toBe('Sin proveedor')
    expect(sheet.getCell('A12').value).toBe('Sal')
  })

  test('filename swaps the extension', () => {
    expect(countXlsxFilename(count)).toBe(
      'inventario-tejupilco-2026-11-18.xlsx',
    )
  })
})

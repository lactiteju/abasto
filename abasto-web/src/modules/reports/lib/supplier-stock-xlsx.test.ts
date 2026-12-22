import { describe, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'
import {
  buildInventoryAtCostXlsx,
  buildSupplierEntriesXlsx,
} from '#/modules/reports/lib/supplier-stock-xlsx'

const meta = {
  business: 'Tejulácteos',
  scope: 'Almacén Tejupilco',
  generatedAt: '30 nov 2026',
}

/** Values of every row from the header on. */
async function table(bytes: ArrayBuffer) {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(bytes)
  const sheet = workbook.worksheets[0]
  const rows: Array<Array<unknown>> = []
  for (let line = 5; line <= sheet.rowCount; line += 1) {
    rows.push((sheet.getRow(line).values as Array<unknown>).slice(1))
  }
  return { title: sheet.getCell('A2').value, rows }
}

describe('buildSupplierEntriesXlsx', () => {
  test('has the opening stock, a column per delivery and the total', async () => {
    const { title, rows } = await table(
      await buildSupplierEntriesXlsx(
        {
          range: { from: '2026-11-01', to: '2026-11-30' },
          openingDay: '2026-10-31',
          deliveries: [
            { day: '2026-11-18', label: 'F-1', warehouse: 'A', boxes: 20 },
            { day: '2026-11-18', label: 'F-2', warehouse: 'A', boxes: 0.5 },
          ],
          rows: [
            {
              productId: 'p',
              name: 'Leche',
              sku: 'L1',
              boxFactor: 12,
              openingBoxes: 90,
              boxes: [20, 0.5],
              totalBoxes: 110.5,
            },
            {
              productId: 'q',
              name: 'Queso',
              sku: 'Q1',
              boxFactor: 6,
              openingBoxes: 1,
              boxes: [0, 0],
              totalBoxes: 1,
            },
          ],
          totals: { openingBoxes: 91, totalBoxes: 111.5 },
        },
        meta,
      ),
    )
    expect(title).toBe('Entradas de proveedor · 1 al 30 nov 2026')
    expect(rows[0]).toEqual([
      'SKU',
      'PRODUCTO',
      'PIEZAS POR CAJA',
      'INVENTARIO AL 31/10/2026',
      '18/11/2026\nF-1',
      '18/11/2026\nF-2',
      'TOTAL DE ENTRADAS',
    ])
    expect(rows[1]).toEqual(['L1', 'Leche', 12, 90, 20, 0.5, 110.5])
    expect(rows[2][3]).toBe(1)
    expect(rows[2][4] ?? null).toBeNull()
    expect(rows[2][6]).toBe(1)
    expect(rows[3].slice(3)).toEqual([91, 20, 0.5, 111.5])
  })
})

describe('buildInventoryAtCostXlsx', () => {
  const row = {
    productId: 'p',
    name: 'Leche',
    sku: 'L1',
    boxes: 491,
    costPerBoxCents: 28059,
    valueCents: 13_776_993,
  }
  const base = {
    day: '2026-11-30',
    rows: [row],
    totals: { boxes: 491, valueCents: 13_776_993 },
    pendingOrders: [
      {
        code: 'A00001',
        warehouse: 'Tejupilco',
        expectedOn: '2026-12-01',
        valueCents: 100_00,
      },
    ],
  }
  const money = (rows: Array<Array<unknown>>) =>
    rows.filter((line) => line[1]).map((line) => [line[1], line[4]])

  test('lists the table, then orders, other warehouses and the totals', async () => {
    const { title, rows } = await table(
      await buildInventoryAtCostXlsx(
        {
          ...base,
          warehouse: 'Tejupilco',
          otherWarehouses: [{ name: 'Arcelia', valueCents: 50_00 }],
          grandTotalCents: 13_791_993,
        },
        meta,
      ),
    )
    expect(title).toBe(
      'Inventario a costo de proveedor · Tejupilco · 30 nov 2026',
    )
    expect(rows[1]).toEqual(['L1', 'Leche', 280.59, 491, 137_769.93])
    expect(money(rows.slice(2))).toEqual([
      ['Total', 137_769.93],
      ['Pedido A00001 · Tejupilco · para el 1 dic 2026', 100],
      ['Valor del inventario de Arcelia', 50],
      ['Total', 150],
      ['Valor total del inventario (con pedidos)', 137_919.93],
    ])
  })

  test('has no subtotal when the table covers every warehouse', async () => {
    const { rows } = await table(
      await buildInventoryAtCostXlsx(
        {
          ...base,
          pendingOrders: [],
          warehouse: null,
          otherWarehouses: [{ name: 'Tejupilco', valueCents: 13_776_993 }],
          grandTotalCents: 13_776_993,
        },
        meta,
      ),
    )
    expect(money(rows.slice(2))).toEqual([
      ['Total', 137_769.93],
      ['Valor del inventario de Tejupilco', 137_769.93],
      ['Valor total del inventario', 137_769.93],
    ])
  })
})

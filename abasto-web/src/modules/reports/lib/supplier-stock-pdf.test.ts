import { describe, expect, test } from 'bun:test'
import {
  buildInventoryAtCostPdf,
  buildSupplierEntriesPdf,
} from '#/modules/reports/lib/supplier-stock-pdf'
import {
  inventoryAtCostFilename,
  supplierEntriesFilename,
} from '#/modules/reports/lib/supplier-stock-sheet'
import type {
  InventoryAtCost,
  SupplierEntries,
} from '#/modules/reports/types/supplier-stock'

const meta = {
  business: 'Tejulácteos',
  scope: 'Almacén Tejupilco',
  generatedAt: '23 dic 2026',
}
const labels = Array.from(
  { length: 35 },
  (_, index) => `COL-${String(index + 1).padStart(2, '0')}`,
)
const entries: SupplierEntries = {
  range: { from: '2026-12-01', to: '2026-12-23' },
  openingDay: '2026-11-30',
  deliveries: labels.map((label, index) => ({
    kind: index % 3 === 0 ? 'transfer' : 'supplier',
    day: '2026-12-02',
    label,
    warehouse: 'Tejupilco',
    boxes: 1,
  })),
  rows: [
    {
      productId: 'p',
      name: 'Leche entera',
      sku: 'L1',
      boxFactor: 12,
      openingBoxes: 3,
      boxes: labels.map(() => 1),
      totalBoxes: 38,
    },
  ],
  totals: { openingBoxes: 3, totalBoxes: 38 },
}
const cost: InventoryAtCost = {
  day: '2026-12-23',
  warehouse: 'Tejupilco',
  rows: [
    {
      productId: 'p',
      name: 'Leche entera',
      sku: 'L1',
      boxes: 4,
      costPerBoxCents: 280_59,
      valueCents: 1122_36,
    },
  ],
  totals: { boxes: 4, valueCents: 1122_36 },
  pendingOrders: [
    {
      code: 'A00001',
      warehouse: 'Tejupilco',
      expectedOn: '2026-12-24',
      valueCents: 100_00,
    },
  ],
  otherWarehouses: [{ name: 'Arcelia', valueCents: 50_00 }],
  grandTotalCents: 1272_36,
}

describe('buildSupplierEntriesPdf', () => {
  test('splits many columns over pages, repeating the product, losing none', async () => {
    const doc = await buildSupplierEntriesPdf(entries, meta)
    const text = doc.output()
    const pages = doc.getNumberOfPages()
    expect(pages).toBeGreaterThan(1)
    for (const label of labels) expect(text).toContain(`(${label})`)
    expect(text.split('(PRODUCTO)').length - 1).toBe(pages)
    expect(text.split('(L1)').length - 1).toBe(pages)
    expect(text).toContain('(TOTAL DE)')
    expect(text).not.toContain('...')
  })

  test('says so when there is nothing', async () => {
    const doc = await buildSupplierEntriesPdf(
      { ...entries, deliveries: [], rows: [] },
      meta,
    )
    expect(doc.output()).toContain(
      'No hay entradas ni inventario con estos filtros.',
    )
  })
})

describe('buildInventoryAtCostPdf', () => {
  test('has the table and the summary lines', async () => {
    const text = (await buildInventoryAtCostPdf(cost, meta)).output()
    for (const part of [
      'DISPONIBLE',
      '$ 280.59',
      'Pedido A00001',
      'Valor del inventario de Arcelia',
      '$ 1,272.36',
    ]) {
      expect(text).toContain(part)
    }
  })

  test('says so when there is no stock', async () => {
    const doc = await buildInventoryAtCostPdf(
      { ...cost, rows: [], totals: { boxes: 0, valueCents: 0 } },
      meta,
    )
    expect(doc.output()).toContain('No hay inventario con estos filtros.')
  })
})

describe('supplier file names', () => {
  test('are those of the Excel files, with either extension', () => {
    expect(supplierEntriesFilename(entries, 'pdf')).toBe(
      'entradas-proveedor 01-12-2026 al 23-12-2026.pdf',
    )
    expect(supplierEntriesFilename(entries, 'xlsx')).toBe(
      'entradas-proveedor 01-12-2026 al 23-12-2026.xlsx',
    )
    expect(inventoryAtCostFilename(cost, 'pdf')).toBe(
      'inventario-a-costo 23-12-2026.pdf',
    )
  })
})

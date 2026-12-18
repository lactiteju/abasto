import { describe, expect, test } from 'bun:test'
import { buildTransferSheet } from '#/modules/transfers/lib/transfer-pdf'
import type { TransferListItem } from '#/modules/transfers/services/transfer-reads'

const transfer = {
  id: 'abcdef12-0000',
  status: 'Recibido',
  fromWarehouseName: 'A',
  toWarehouseName: 'B',
  notes: '',
  createdByName: 'Ana',
  createdAt: new Date('2026-12-01T12:00:00Z'),
  receivedTotal: 36,
  lines: [
    {
      id: '1',
      productId: 'p',
      productName: 'Leche',
      sku: 'L1',
      imageUrl: null,
      unit: 'pieza',
      packName: 'Caja',
      factor: 12,
      lotCode: 'X',
      expiresOn: null,
      quantity: 41,
      receivedQuantity: 36,
    },
  ],
} as unknown as TransferListItem

describe('buildTransferSheet', () => {
  test('lists boxes + pieces and totals', () => {
    const sheet = buildTransferSheet(transfer)
    expect(sheet.rows[0]).toEqual([
      'Leche',
      'L1',
      'X',
      '3 cajas + 5 piezas',
      '3 cajas',
    ])
    expect(sheet.totals).toEqual([
      'Total enviado: 3 cajas + 5 piezas',
      'Total recibido: 3 cajas',
    ])
  })
})

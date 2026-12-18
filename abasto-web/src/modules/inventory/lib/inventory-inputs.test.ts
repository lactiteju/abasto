import { describe, expect, test } from 'bun:test'
import { AppError } from '#/lib/errors'
import { parseInput } from '#/lib/boundary'
import {
  adjustInput,
  countInput,
  lossInput,
  minimumInput,
  orderIdInput,
  overviewInput,
  pendingsInput,
  receiveOrderInput,
  returnInput,
  supplierOrdersInput,
  standardPricesInput,
} from '#/modules/inventory/lib/inventory-inputs'

const fails = (schema: Parameters<typeof parseInput>[0], data: unknown) => {
  try {
    parseInput(schema, data)
  } catch (error) {
    return error instanceof AppError && error.code === 'invalid'
  }
  return false
}

describe('server function input shapes', () => {
  test('overview takes an optional warehouse id', () => {
    expect(parseInput(overviewInput, {})).toEqual({})
    expect(parseInput(overviewInput, { warehouseId: 'w1' })).toEqual({
      warehouseId: 'w1',
    })
    expect(fails(overviewInput, { warehouseId: 5 })).toBe(true)
  })

  test('adjust, loss, count and minimum', () => {
    expect(
      parseInput(adjustInput, { lotId: 'l', quantity: -2, reason: 'x' }),
    ).toEqual({
      lotId: 'l',
      quantity: -2,
      reason: 'x',
    })
    expect(
      parseInput(lossInput, {
        lotId: 'l',
        quantity: 2,
        category: 'otro',
        reason: 'x',
      }).category,
    ).toBe('otro')
    expect(
      fails(lossInput, {
        lotId: 'l',
        quantity: 2,
        category: 'robo',
        reason: 'x',
      }),
    ).toBe(true)
    expect(
      parseInput(countInput, {
        productId: 'p',
        warehouseId: 'w',
        countedQuantity: 0,
      }),
    ).toEqual({ productId: 'p', warehouseId: 'w', countedQuantity: 0 })
    expect(
      parseInput(minimumInput, { productId: 'p', warehouseId: 'w', minimum: 3 })
        .minimum,
    ).toBe(3)
    expect(fails(minimumInput, { productId: 'p', warehouseId: 'w' })).toBe(true)
  })

  test('standard prices take a warehouse id', () => {
    expect(parseInput(standardPricesInput, { warehouseId: 'w1' })).toEqual({
      warehouseId: 'w1',
    })
    expect(fails(standardPricesInput, {})).toBe(true)
  })
})

describe('supplier order input shapes', () => {
  test('reception takes boxes per line and optional replacements', () => {
    const valid = {
      purchaseId: 'o1',
      lines: [{ lineId: 'l1', receivedBoxes: 4, damagedBoxes: 1 }],
      replacements: [{ pendingId: 'b1', boxes: 2 }],
    }
    expect(parseInput(receiveOrderInput, valid)).toEqual(valid)
    expect(
      parseInput(receiveOrderInput, { purchaseId: 'o1', lines: [] }),
    ).toEqual({ purchaseId: 'o1', lines: [] })
    expect(
      fails(receiveOrderInput, {
        ...valid,
        lines: [{ lineId: 'l1', receivedBoxes: 1.5, damagedBoxes: 0 }],
      }),
    ).toBe(true)
  })

  test('reception takes optional loose pieces and rejects fractions', () => {
    const withPieces = {
      purchaseId: 'o1',
      lines: [
        {
          lineId: 'l1',
          receivedBoxes: 3,
          receivedPieces: 5,
          damagedBoxes: 0,
          damagedPieces: 2,
        },
      ],
    }
    expect(parseInput(receiveOrderInput, withPieces)).toEqual(withPieces)
    expect(
      fails(receiveOrderInput, {
        ...withPieces,
        lines: [{ ...withPieces.lines[0], receivedPieces: 0.5 }],
      }),
    ).toBe(true)
  })

  test('queue, order id, pendings and returns', () => {
    expect(
      parseInput(supplierOrdersInput, { warehouseId: 'w1', status: 'Pedido' }),
    ).toEqual({ warehouseId: 'w1', status: 'Pedido' })
    expect(
      fails(supplierOrdersInput, { warehouseId: 'w1', status: 'Otro' }),
    ).toBe(true)
    expect(parseInput(orderIdInput, { purchaseId: 'o1' })).toEqual({
      purchaseId: 'o1',
    })
    expect(fails(orderIdInput, {})).toBe(true)
    expect(fails(pendingsInput, {})).toBe(true)
    expect(parseInput(pendingsInput, { warehouseId: 'w1' })).toEqual({
      warehouseId: 'w1',
    })
    const giveBack = {
      pendingId: 'b2',
      boxes: 1,
      resolution: 'discount' as const,
      creditCents: 500,
    }
    expect(parseInput(returnInput, giveBack)).toEqual(giveBack)
    expect(fails(returnInput, { ...giveBack, resolution: 'gift' })).toBe(true)
  })
})
